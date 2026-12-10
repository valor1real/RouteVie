import { useEffect, useRef } from "react";
import { RotateCcw } from "lucide-react";
import L from "leaflet";

import "./LiveMap.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3000/api";

const MAP_CENTER = [31.6295, -7.9811];
const INITIAL_ZOOM = 13;

// ==========================================
// LIVE MAP
// ==========================================

function LiveMap({ token, socket = null }) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);

  // Markers are identified by hospital + ambulance.
  const markersRef = useRef(new Map());

  // Contains only ambulances with an active mission.
  const activeMissionsRef = useRef(new Map());

  // ==========================================
  // MAP + ACTIVE MISSION MANAGEMENT
  // ==========================================

  useEffect(() => {
    if (!mapContainerRef.current) return;

    let active = true;

    const map = L.map(mapContainerRef.current, {
      center: MAP_CENTER,
      zoom: INITIAL_ZOOM,
      zoomControl: true,
      scrollWheelZoom: true,
    });

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors',
    }).addTo(map);

    mapInstanceRef.current = map;

    // Layer dedicated to traffic-light detection zones.
    const trafficLightZonesLayer = L.layerGroup().addTo(map);

    markersRef.current = new Map();
    activeMissionsRef.current = new Map();

    // Assign a distinct color to each ambulance.
    const ambulanceColors = new Map();
    let nextColorIndex = 0;

    function getAmbulanceColor(key) {
      if (ambulanceColors.has(key)) {
        return ambulanceColors.get(key);
      }

      // Golden-angle spacing gives visually distinct hues.
      const hue = Math.round((nextColorIndex * 137.508) % 360);
      const color = `hsl(${hue}, 75%, 43%)`;

      ambulanceColors.set(key, color);
      nextColorIndex += 1;

      return color;
    }

    const frameId = requestAnimationFrame(() => {
      map.invalidateSize();
    });

    // ======================================
    // VALIDATE IDENTIFIERS
    // ======================================

    function getMissionKey(idHopital, idAmbulance) {
      const hospitalId = Number(idHopital);
      const ambulanceId = Number(idAmbulance);

      if (
        !Number.isSafeInteger(hospitalId) ||
        hospitalId <= 0 ||
        !Number.isSafeInteger(ambulanceId) ||
        ambulanceId <= 0
      ) {
        return null;
      }

      return `${hospitalId}:${ambulanceId}`;
    }

    // ======================================
    // VALIDATE GPS COORDINATES
    // ======================================

    function getValidCoordinates(latitudeValue, longitudeValue) {
      if (
        latitudeValue === null ||
        latitudeValue === undefined ||
        longitudeValue === null ||
        longitudeValue === undefined ||
        String(latitudeValue).trim() === "" ||
        String(longitudeValue).trim() === ""
      ) {
        return null;
      }

      const latitude = Number(latitudeValue);
      const longitude = Number(longitudeValue);

      if (
        !Number.isFinite(latitude) ||
        latitude < -90 ||
        latitude > 90 ||
        !Number.isFinite(longitude) ||
        longitude < -180 ||
        longitude > 180
      ) {
        return null;
      }

      return { latitude, longitude };
    }

    // ======================================
    // TRAFFIC-LIGHT DETECTION ZONES
    // ======================================

    const ZONE_700_STYLE = {
      color: "#16A34A",
      weight: 2,
      opacity: 1,
      fillColor: "#16A34A",
      fillOpacity: 0.4,
    };

    const ZONE_300_STYLE = {
      color: "#F97316",
      weight: 2,
      opacity: 1,
      fillColor: "#F97316",
      fillOpacity: 0.4,
    };

    // Get rectangle boundaries from database fields.

    function getZoneBounds(feu, distanceMeters) {
      const suffix = `${distanceMeters}m`;

      const values = [
        feu[`latmin_zone_${suffix}`],
        feu[`latmax_zone_${suffix}`],
        feu[`longmin_zone_${suffix}`],
        feu[`longmax_zone_${suffix}`],
      ];

      // Ignore zones with incomplete coordinates.

      if (
        values.some(
          (value) =>
            value === null ||
            value === undefined ||
            String(value).trim() === "",
        )
      ) {
        return null;
      }

      const [latMin, latMax, longMin, longMax] = values.map(Number);

      if (
        ![latMin, latMax, longMin, longMax].every(Number.isFinite) ||
        latMin < -90 ||
        latMax > 90 ||
        longMin < -180 ||
        longMax > 180 ||
        latMin > latMax ||
        longMin > longMax
      ) {
        return null;
      }

      // Leaflet rectangle format:
      // [[south, west], [north, east]]

      return [
        [latMin, longMin],
        [latMax, longMax],
      ];
    }

    // Create popup information for each zone.

    function createZonePopupContent(feu, distanceMeters) {
      const container = document.createElement("div");
      container.className = "live-map-popup";

      const title = document.createElement("strong");
      title.className = "live-map-popup__title";
      title.textContent = `Zone de détection ${distanceMeters} m`;

      const feuRow = document.createElement("div");
      feuRow.className = "live-map-popup__row";
      feuRow.textContent = `Feu tricolore : ${feu.id_feu}`;

      container.append(title, feuRow);

      if (feu.nom_carrefour) {
        const carrefourRow = document.createElement("div");
        carrefourRow.className = "live-map-popup__row";
        carrefourRow.textContent = `Carrefour : ${feu.nom_carrefour}`;

        container.appendChild(carrefourRow);
      }

      return container;
    }

    // Draw one detection zone.

    function drawDetectionZone(feu, distanceMeters, style) {
      const bounds = getZoneBounds(feu, distanceMeters);

      if (!bounds) return;

      const rectangle = L.rectangle(bounds, style);

      rectangle.bindPopup(createZonePopupContent(feu, distanceMeters));

      rectangle.addTo(trafficLightZonesLayer);
    }

    // Draw all zones from the database.
    // Draw 700 m first so that 300 m zones appear above them.

    function drawTrafficLightZones(feux) {
      trafficLightZonesLayer.clearLayers();

      feux.forEach((feu) => {
        drawDetectionZone(feu, 700, ZONE_700_STYLE);
      });

      feux.forEach((feu) => {
        drawDetectionZone(feu, 300, ZONE_300_STYLE);
      });
    }

    // ======================================
    // LOAD TRAFFIC-LIGHT ZONES FROM API
    // GET /api/feux-tricolores
    // ======================================

    async function loadTrafficLightZones() {
      if (!token) return;

      try {
        const response = await fetch(`${API_URL}/feux-tricolores`, {
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          throw new Error(
            data.message || "Impossible de récupérer les zones des feux.",
          );
        }

        if (!active) return;

        const feux = Array.isArray(data.feux) ? data.feux : [];

        drawTrafficLightZones(feux);
      } catch (error) {
        if (active) {
          console.error("Traffic-light zones loading error:", error);
        }
      }
    }

    // ======================================
    // CREATE POPUP CONTENT
    // ======================================

    function createPopupContent(mission) {
      const container = document.createElement("div");
      container.className = "live-map-popup";

      const ambulanceTitle = document.createElement("strong");
      ambulanceTitle.className = "live-map-popup__title";
      ambulanceTitle.textContent = mission.matricule || "Ambulance";

      const ambulanceId = document.createElement("div");
      ambulanceId.className = "live-map-popup__row";
      ambulanceId.textContent = `Identifiant : AMB-${String(mission.id_ambulance).padStart(3, "0")}`;

      const missionLabel = document.createElement("div");
      missionLabel.className = "live-map-popup__row";
      missionLabel.textContent = `Mission : #${mission.id_mission}`;

      const urgencyLabel = document.createElement("div");
      urgencyLabel.className = "live-map-popup__row";
      urgencyLabel.textContent = `Urgence : ${
        mission.urgence === "CRITIQUE" ? "Critique" : "Normale"
      }`;

      container.append(ambulanceTitle, ambulanceId, missionLabel, urgencyLabel);

      return container;
    }

    // ======================================
    // UPDATE OR CREATE AMBULANCE MARKER
    // ======================================

    function updateAmbulanceMarker(mission) {
      if (!active || !mission) return;

      const key = getMissionKey(mission.id_hopital, mission.id_ambulance);

      if (!key) return;

      const coordinates = getValidCoordinates(
        mission.latitude,
        mission.longitude,
      );

      // No GPS position yet: wait for the first location update.
      if (!coordinates) return;

      const position = [coordinates.latitude, coordinates.longitude];

      const popupContent = createPopupContent(mission);

      const existingMarker = markersRef.current.get(key);
      const markerColor = getAmbulanceColor(key);

      const markerStyle = {
        radius: 10,
        color: "#FFFFFF",
        weight: 3,
        fillColor: markerColor,
        fillOpacity: 1,
      };

      if (existingMarker) {
        existingMarker.setLatLng(position);
        existingMarker.setStyle(markerStyle);
        existingMarker.setPopupContent(popupContent);
        return;
      }

      const marker = L.circleMarker(position, markerStyle).addTo(map);

      marker.bindPopup(popupContent, {
        minWidth: 175,
        maxWidth: 240,
      });

      markersRef.current.set(key, marker);
    }

    // ======================================
    // REMOVE AMBULANCE MARKER
    // ======================================

    function removeAmbulanceMarker(key) {
      const marker = markersRef.current.get(key);

      if (marker) {
        map.removeLayer(marker);
        markersRef.current.delete(key);
      }

      activeMissionsRef.current.delete(key);
    }

    // ======================================
    // ADD OR UPDATE ACTIVE MISSION
    // ======================================

    function updateActiveMission(mission) {
      if (!mission) return;

      const key = getMissionKey(mission.id_hopital, mission.id_ambulance);

      if (!key) return;

      if (mission.statut_mission !== "EN_COURS") {
        removeAmbulanceMarker(key);
        return;
      }

      activeMissionsRef.current.set(key, mission);

      updateAmbulanceMarker(mission);
    }

    // ======================================
    // LOAD ACTIVE MISSIONS FROM API
    // GET /api/missions
    // ======================================

    async function loadActiveMissions() {
      if (!token) return;

      try {
        const response = await fetch(`${API_URL}/missions`, {
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          throw new Error(
            data.message || "Impossible de récupérer les missions.",
          );
        }

        if (!active) return;

        const missions = Array.isArray(data.missions) ? data.missions : [];

        const nextActiveMissions = new Map();

        missions.forEach((mission) => {
          if (mission.statut_mission !== "EN_COURS") return;

          const key = getMissionKey(mission.id_hopital, mission.id_ambulance);

          if (!key) return;

          nextActiveMissions.set(key, mission);
        });

        // Remove markers belonging to missions no longer active.

        for (const [key, marker] of markersRef.current.entries()) {
          if (!nextActiveMissions.has(key)) {
            map.removeLayer(marker);
            markersRef.current.delete(key);
          }
        }

        // Replace the current active mission collection.

        activeMissionsRef.current = nextActiveMissions;

        // Display ambulances that have a valid GPS position.

        nextActiveMissions.forEach((mission) => {
          updateAmbulanceMarker(mission);
        });
      } catch (error) {
        if (active) {
          console.error("Live map active missions loading error:", error);
        }
      }
    }

    // ======================================
    // SOCKET: MISSION CREATED / UPDATED / FINISHED
    // ======================================

    function handleMissionChange(update) {
      if (!update) return;

      const mission = update.mission;

      const idHopital = mission?.id_hopital ?? update.id_hopital;

      const idAmbulance = mission?.id_ambulance ?? update.id_ambulance;

      const key = getMissionKey(idHopital, idAmbulance);

      if (!key) {
        loadActiveMissions();
        return;
      }

      // Finished mission: remove its ambulance marker.

      if (
        update.action === "finished" ||
        mission?.statut_mission === "TERMINEE"
      ) {
        removeAmbulanceMarker(key);
        return;
      }

      // Active mission: display or update its ambulance.

      if (mission?.statut_mission === "EN_COURS") {
        updateActiveMission(mission);
        return;
      }

      // Fallback for an unexpected event format.

      loadActiveMissions();
    }

    // ======================================
    // SOCKET: LIVE GPS UPDATE
    // ======================================

    function handleLocationUpdate(update) {
      if (!active || !update) return;

      const key = getMissionKey(update.id_hopital, update.id_ambulance);

      if (!key) return;

      // Ignore GPS updates from ambulances without active missions.

      const activeMission = activeMissionsRef.current.get(key);

      if (!activeMission) return;

      // Ignore GPS packets belonging to another mission.

      if (
        update.id_mission !== undefined &&
        update.id_mission !== null &&
        Number(update.id_mission) !== Number(activeMission.id_mission)
      ) {
        return;
      }

      const coordinates = getValidCoordinates(
        update.latitude,
        update.longitude,
      );

      if (!coordinates) return;

      const updatedMission = {
        ...activeMission,
        latitude: coordinates.latitude,
        longitude: coordinates.longitude,
      };

      activeMissionsRef.current.set(key, updatedMission);

      updateAmbulanceMarker(updatedMission);
    }

    // ======================================
    // REGISTER SOCKET EVENTS
    // ======================================

    socket?.on("missions:changed", handleMissionChange);
    socket?.on("ambulance:location", handleLocationUpdate);

    // ======================================
    // INITIAL LOAD
    // ======================================

    loadTrafficLightZones();
    loadActiveMissions();

    const refreshIntervalId = window.setInterval(() => {
      loadActiveMissions();
    }, 2000);

    // ======================================
    // CLEANUP
    // ======================================

    return () => {
      active = false;

      cancelAnimationFrame(frameId);
      window.clearInterval(refreshIntervalId);

      socket?.off("missions:changed", handleMissionChange);
      socket?.off("ambulance:location", handleLocationUpdate);

      markersRef.current.clear();
      activeMissionsRef.current.clear();

      map.remove();

      mapInstanceRef.current = null;
    };
  }, [token, socket]);

  // ==========================================
  // RECENTER MAP
  // ==========================================

  function handleRecenter() {
    const map = mapInstanceRef.current;

    if (!map) return;

    const markers = Array.from(markersRef.current.values());

    if (markers.length > 0) {
      const bounds = L.featureGroup(markers).getBounds();

      map.fitBounds(bounds, {
        padding: [40, 40],
        maxZoom: 16,
      });

      return;
    }

    map.setView(MAP_CENTER, INITIAL_ZOOM);
  }

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <div className="live-map-page">
      <div className="live-map-page__heading">
        <h1>Carte en direct</h1>

        <p>Visualisez les ambulances ayant une mission en cours.</p>
      </div>

      <section className="live-map">
        <div className="live-map__toolbar">
          <span className="live-map__toolbar-label">Ambulances en mission</span>

          <button
            type="button"
            className="live-map__recenter"
            onClick={handleRecenter}
          >
            <RotateCcw size={15} strokeWidth={1.8} />
            <span>Recentrer</span>
          </button>
        </div>

        <div
          ref={mapContainerRef}
          className="live-map__canvas"
          aria-label="Carte interactive des ambulances en mission"
        />
      </section>
    </div>
  );
}

export default LiveMap;
