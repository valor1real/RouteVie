import { useEffect, useRef, useState } from "react";

import { LogOut, Siren, MapPin, Play, Square } from "lucide-react";

import BrandLogo from "../../components/common/BrandLogo";

import {
  DEFAULT_TEST_FIRE_ID,
  TEST_LED_ACTIVE,
  TEST_ROUTES,
} from "./dynamicTrafficLightTestConfig";

import "./AmbulanceInterface.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3000/api";
const SHOW_TEMPORARY_MISSION_BUTTONS = false;

// ==========================================
// URGENCY
// ==========================================

const urgencyLevels = {
  NORMALE: {
    label: "Normale",
    description: "Priorité normale",
    className: "normal",
  },

  CRITIQUE: {
    label: "Critique",
    description: "Priorité critique",
    className: "critical",
  },
};

function wait(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

// ==========================================
// API REQUESTS
// ==========================================

async function getCurrentMission(token) {
  const response = await fetch(`${API_URL}/driver/missions/current`, {
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
    },
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || "Impossible de récupérer la mission.");
  }

  return data;
}

async function sendTestMissionAction(token, endpoint, body) {
  const response = await fetch(`${API_URL}${endpoint}`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || "Impossible de traiter la mission.");
  }

  return data;
}

async function saveMissionDescription(token, missionId, description) {
  const response = await fetch(
    `${API_URL}/driver/missions/${missionId}/description`,
    {
      method: "PATCH",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        description_mission: description,
      }),
    },
  );

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || "Impossible d'enregistrer la description.");
  }

  return data;
}

// ==========================================
// DATE FORMAT
// ==========================================

function formatMissionDate(value) {
  if (!value) return "—";

  const date = new Date(String(value).replace(" ", "T"));

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

// ==========================================
// COORDINATE FORMAT
// ==========================================

function formatCoordinates(latitude, longitude) {
  if (
    latitude === null ||
    latitude === undefined ||
    longitude === null ||
    longitude === undefined
  ) {
    return "Non disponible";
  }

  const lat = Number(latitude);
  const lng = Number(longitude);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return "Non disponible";
  }

  return `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
}

// ==========================================
// GPS STATUS
// ==========================================

function GpsStatus({ position }) {
  const hasGpsPosition =
    position !== null &&
    Number.isFinite(position.latitude) &&
    Number.isFinite(position.longitude);

  return (
    <div className="ambulance-gps-status">
      <div className="ambulance-gps-status__information">
        <div className="ambulance-gps-status__icon">
          <MapPin size={17} strokeWidth={1.8} />
        </div>

        <span className="ambulance-gps-status__label">Position GPS</span>
      </div>

      <span
        className={`ambulance-gps-status__value ${
          hasGpsPosition
            ? "ambulance-gps-status__value--connected"
            : "ambulance-gps-status__value--pending"
        }`}
      >
        <span className="ambulance-gps-status__dot" />
        {hasGpsPosition ? "Position reçue" : "En attente"}
      </span>
    </div>
  );
}

// ==========================================
// AMBULANCE INTERFACE
// ==========================================

function AmbulanceInterface({
  token,
  ambulanceId,
  ambulance = null,
  driver = null,
  onLogout,
  socket = null,
}) {
  const [simulationCompleted, setSimulationCompleted] = useState(false);

  const [currentMission, setCurrentMission] = useState(null);
  const currentMissionRef = useRef(null);

  const [missionStatus, setMissionStatus] = useState("waiting");

  const [gpsPosition, setGpsPosition] = useState(null);

  const [missionLoading, setMissionLoading] = useState(true);

  const [missionActionLoading, setMissionActionLoading] = useState(false);

  const [missionError, setMissionError] = useState("");

  const [selectedFireId, setSelectedFireId] = useState(DEFAULT_TEST_FIRE_ID);

  // Optional description dialog, shown only after mission completion.

  const [finishModalOpen, setFinishModalOpen] = useState(false);

  const [finishMissionId, setFinishMissionId] = useState(null);

  const [finishDescription, setFinishDescription] = useState("");

  const [finishError, setFinishError] = useState("");

  const isMissionActive = missionStatus === "active";

  const currentUrgency =
    urgencyLevels[currentMission?.urgence] || urgencyLevels.NORMALE;

  useEffect(() => {
    currentMissionRef.current = currentMission;
  }, [currentMission]);

  // ==========================================
  // BLOCK COMMON RELOAD SHORTCUTS DURING A MISSION
  // ==========================================

  useEffect(() => {
    if (!isMissionActive) return undefined;

    function preventMissionReload(event) {
      const key = String(event.key || "").toLowerCase();
      const refreshShortcut =
        key === "f5" || ((event.ctrlKey || event.metaKey) && key === "r");

      if (refreshShortcut) {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation?.();
      }
    }

    function preventPageContextMenu(event) {
      // Prevent the page context menu from offering its Reload command.
      event.preventDefault();
    }

    document.addEventListener("keydown", preventMissionReload, true);
    document.addEventListener("contextmenu", preventPageContextMenu);

    return () => {
      document.removeEventListener("keydown", preventMissionReload, true);
      document.removeEventListener("contextmenu", preventPageContextMenu);
    };
  }, [isMissionActive]);

  // ==========================================
  // TEMPORARY TEST: START MISSION
  // ==========================================

  async function handleStartMission(urgence) {
    if (missionActionLoading || missionLoading || isMissionActive) return;

    const route = TEST_ROUTES[Number(selectedFireId)];

    if (!route) {
      setMissionError("Sélectionnez un feu valide.");
      return;
    }

    setMissionActionLoading(true);
    setMissionError("");

    try {
      const data = await sendTestMissionAction(
        token,
        "/driver/missions/test/start",
        {
          urgence,
          gps: route.start,
        },
      );

      // Keep the selected fire ID in this interface session.
      const mission = {
        ...data.mission,
        id_feu_test: route.id_feu,
      };

      currentMissionRef.current = mission;
      setCurrentMission(mission);
      setMissionStatus("active");
      setSimulationCompleted(false);

      setGpsPosition({
        latitude: Number(mission.latitude ?? route.start.latitude),
        longitude: Number(mission.longitude ?? route.start.longitude),
      });

      setMissionError("");
    } catch (error) {
      setMissionError(error.message);
    } finally {
      setMissionActionLoading(false);
    }
  }

  // ==========================================
  // TEMPORARY TEST: SIMULATE GPS MOVEMENT
  // ==========================================

  async function handleSimulateRoute() {
    if (
      missionActionLoading ||
      missionLoading ||
      !isMissionActive ||
      !currentMission?.id_mission ||
      simulationCompleted
    ) {
      return;
    }

    const route =
      TEST_ROUTES[Number(currentMission.id_feu_test ?? selectedFireId)];

    if (!route) {
      setMissionError("Le feu associé à cette mission est invalide.");
      return;
    }

    setMissionActionLoading(true);
    setMissionError("");

    try {
      // All routes use their own simulation start time,
      // but share the same scheduled arrival duration.
      const simulationStartedAt = Date.now();

      for (let index = 0; index < route.waypoints.length; index += 1) {
        const position = route.waypoints[index];
        const scheduledElapsedMs = route.waypointScheduleMs[index];

        if (!Number.isFinite(scheduledElapsedMs)) {
          throw new Error("Planning de la simulation GPS invalide.");
        }

        // Wait until this waypoint's scheduled time.
        // Absolute timing prevents request delays from accumulating.
        const remainingDelay =
          simulationStartedAt + scheduledElapsedMs - Date.now();

        if (remainingDelay > 0) {
          await wait(remainingDelay);
        }

        let data;

        try {
          data = await sendTestMissionAction(
            token,
            "/driver/missions/test/location",
            {
              id_mission: currentMission.id_mission,
              id_feu: route.id_feu,
              gps: position,
              led_active: TEST_LED_ACTIVE,
            },
          );
        } catch (error) {
          const originalMessage =
            error instanceof Error ? error.message : String(error);

          throw new Error(
            `Échec au point ${index + 1}/${route.waypoints.length} ` +
              `(${position.latitude}, ${position.longitude}) : ${originalMessage}`,
            { cause: error },
          );
        }

        const mission = {
          ...data.mission,
          id_feu_test: route.id_feu,
        };

        currentMissionRef.current = mission;
        setCurrentMission(mission);

        setGpsPosition({
          latitude: position.latitude,
          longitude: position.longitude,
        });
      }

      setSimulationCompleted(true);
      setMissionError("");
    } catch (error) {
      setMissionError(error.message);
    } finally {
      setMissionActionLoading(false);
    }
  }

  // ==========================================
  // TEMPORARY TEST: FINISH MISSION
  // ==========================================

  async function handleFinishMission() {
    if (
      missionActionLoading ||
      !isMissionActive ||
      !currentMission?.id_mission
    ) {
      return;
    }

    const route =
      TEST_ROUTES[Number(currentMission.id_feu_test ?? selectedFireId)];

    if (!route) {
      setMissionError("Le feu associé à cette mission est invalide.");
      return;
    }

    setMissionActionLoading(true);
    setMissionError("");

    try {
      const data = await sendTestMissionAction(
        token,
        "/driver/missions/test/finish",
        {
          id_mission: currentMission.id_mission,
          gps: route.finish,
        },
      );

      const mission = {
        ...data.mission,
        id_feu_test: route.id_feu,
      };

      currentMissionRef.current = mission;
      setCurrentMission(mission);
      setMissionStatus("completed");

      setGpsPosition({
        latitude: Number(mission.latitude ?? route.finish.latitude),
        longitude: Number(mission.longitude ?? route.finish.longitude),
      });

      setFinishMissionId(mission.id_mission);
      setFinishDescription("");
      setFinishError("");
      setFinishModalOpen(true);

      setMissionError("");
    } catch (error) {
      setMissionError(error.message);
    } finally {
      setMissionActionLoading(false);
    }
  }

  // ==========================================
  // SAVE OPTIONAL MISSION DESCRIPTION
  // ==========================================

  async function handleSaveMissionDescription() {
    if (missionActionLoading || !finishMissionId) return;

    const description = finishDescription.trim();

    // Empty description is allowed.
    // Simply close the dialog without sending a request.

    if (!description) {
      handleDismissFinishModal();
      return;
    }

    setMissionActionLoading(true);
    setFinishError("");

    try {
      const data = await saveMissionDescription(
        token,
        finishMissionId,
        description,
      );

      const updatedMission = {
        ...(currentMissionRef.current || {}),
        ...data.mission,
      };
      currentMissionRef.current = updatedMission;
      setCurrentMission(updatedMission);

      setFinishModalOpen(false);
      setFinishMissionId(null);
      setFinishDescription("");
      setFinishError("");
    } catch (error) {
      // Keep the dialog open and preserve the driver's text.
      setFinishError(error.message);
    } finally {
      setMissionActionLoading(false);
    }
  }

  // ==========================================
  // DISMISS OPTIONAL DESCRIPTION
  // ==========================================

  function handleDismissFinishModal() {
    if (missionActionLoading) return;

    // The mission is already completed.
    // Dismissing this dialog does not change its status.

    setFinishModalOpen(false);
    setFinishMissionId(null);
    setFinishDescription("");
    setFinishError("");
  }

  // ==========================================
  // LOAD CURRENT MISSION + SOCKET UPDATES
  // ==========================================

  useEffect(() => {
    let active = true;

    async function loadCurrentMission() {
      try {
        if (!token) {
          throw new Error("Session chauffeur invalide.");
        }

        const data = await getCurrentMission(token);
        if (!active) return;

        if (data.mission) {
          currentMissionRef.current = data.mission;
          setCurrentMission(data.mission);
          setMissionStatus("active");

          if (
            data.mission.latitude !== null &&
            data.mission.latitude !== undefined &&
            data.mission.longitude !== null &&
            data.mission.longitude !== undefined &&
            Number.isFinite(Number(data.mission.latitude)) &&
            Number.isFinite(Number(data.mission.longitude))
          ) {
            setGpsPosition({
              latitude: Number(data.mission.latitude),
              longitude: Number(data.mission.longitude),
            });
          }
        } else {
          currentMissionRef.current = null;
          setCurrentMission(null);
          setMissionStatus("waiting");
          setGpsPosition(null);
        }

        setMissionError("");
      } catch (error) {
        if (active) setMissionError(error.message);
      } finally {
        if (active) setMissionLoading(false);
      }
    }

    function belongsToThisAmbulance(update) {
      if (
        update.id_hopital &&
        ambulance?.id_hopital &&
        Number(update.id_hopital) !== Number(ambulance.id_hopital)
      ) {
        return false;
      }

      if (
        update.id_ambulance &&
        ambulance?.id_ambulance &&
        Number(update.id_ambulance) !== Number(ambulance.id_ambulance)
      ) {
        return false;
      }

      return true;
    }

    function handleMissionChanged(update = {}) {
      if (!belongsToThisAmbulance(update)) return;

      // A Node-RED FIN packet has already completed the mission.
      if (update.action === "finished") {
        const finishedMission = update.mission || {
          ...(currentMissionRef.current || {}),
          id_mission: update.id_mission,
          statut_mission: "TERMINEE",
        };

        currentMissionRef.current = finishedMission;
        setCurrentMission(finishedMission);
        setMissionStatus("completed");

        if (
          finishedMission.latitude !== null &&
          finishedMission.latitude !== undefined &&
          finishedMission.longitude !== null &&
          finishedMission.longitude !== undefined &&
          Number.isFinite(Number(finishedMission.latitude)) &&
          Number.isFinite(Number(finishedMission.longitude))
        ) {
          setGpsPosition({
            latitude: Number(finishedMission.latitude),
            longitude: Number(finishedMission.longitude),
          });
        }

        setFinishMissionId(update.id_mission || finishedMission.id_mission);
        setFinishDescription("");
        setFinishError("");
        setFinishModalOpen(true);
        return;
      }

      // Report updates do not start a new mission or reopen the form.
      if (update.action === "report_updated") return;

      // Apply a creation event immediately so reload shortcuts are blocked
      // as soon as this ambulance receives its own new mission event.
      if (update.action === "created" && update.mission) {
        currentMissionRef.current = update.mission;
        setCurrentMission(update.mission);
        setMissionStatus("active");
      }

      loadCurrentMission();
    }

    function handleLocationUpdate(update = {}) {
      if (!belongsToThisAmbulance(update)) return;

      const latitude = Number(update.latitude);
      const longitude = Number(update.longitude);

      if (
        !Number.isFinite(latitude) ||
        latitude < -90 ||
        latitude > 90 ||
        !Number.isFinite(longitude) ||
        longitude < -180 ||
        longitude > 180
      ) {
        return;
      }

      setGpsPosition({ latitude, longitude });

      const previousMission = currentMissionRef.current;
      if (previousMission) {
        const updatedMission = { ...previousMission, latitude, longitude };
        currentMissionRef.current = updatedMission;
        setCurrentMission(updatedMission);
      }
    }

    loadCurrentMission();

    socket?.on("missions:changed", handleMissionChanged);
    socket?.on("ambulance:location", handleLocationUpdate);

    return () => {
      active = false;
      socket?.off("missions:changed", handleMissionChanged);
      socket?.off("ambulance:location", handleLocationUpdate);
    };
  }, [token, socket, ambulance?.id_hopital, ambulance?.id_ambulance]);

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <main className="ambulance-interface">
      {/* HEADER */}

      <header className="ambulance-header">
        <div className="ambulance-header__brand">
          <BrandLogo className="ambulance-header__logo" size={32} />
          <span className="ambulance-header__name">RouteVie</span>
        </div>

        <div className="ambulance-header__actions">
          <button
            type="button"
            className="ambulance-logout"
            onClick={() => onLogout?.()}
            disabled={isMissionActive || missionActionLoading || missionLoading}
            title={
              isMissionActive
                ? "Terminez la mission avant de vous déconnecter."
                : "Déconnexion"
            }
          >
            <LogOut size={16} strokeWidth={1.8} />
            <span>Déconnexion</span>
          </button>
        </div>
      </header>

      {/* MAIN CONTENT */}

      <div className="ambulance-content">
        <div className="ambulance-heading">
          <h1>Espace ambulance</h1>

          <p>
            Consultez les informations du véhicule, du chauffeur et de
            l'intervention.
          </p>
        </div>

        {/* AMBULANCE AND DRIVER INFORMATION */}

        <section className="ambulance-identity-card">
          <div className="ambulance-identity-card__section">
            <div className="ambulance-identity-card__heading">
              <span>VÉHICULE</span>
              <h2>Informations de l'ambulance</h2>
            </div>

            <div className="ambulance-identity-card__details">
              <div>
                <span>Identifiant</span>
                <strong>
                  {ambulance?.id_ambulance
                    ? `AMB-${String(ambulance.id_ambulance).padStart(3, "0")}`
                    : "—"}
                </strong>
              </div>

              <div>
                <span>Immatriculation</span>
                <strong>{ambulance?.matricule || ambulanceId || "—"}</strong>
              </div>

              <div>
                <span>Disponibilité</span>
                <strong>
                  {ambulance?.disponibilite === "DISPONIBLE"
                    ? "Disponible"
                    : ambulance?.disponibilite === "NON_DISPONIBLE"
                      ? "Non disponible"
                      : "—"}
                </strong>
              </div>
            </div>
          </div>

          <div className="ambulance-identity-card__section">
            <div className="ambulance-identity-card__heading">
              <span>PERSONNEL</span>
              <h2>Chauffeur affecté</h2>
            </div>

            <div className="ambulance-identity-card__details">
              <div>
                <span>Nom complet</span>
                <strong>
                  {driver ? `${driver.prenom} ${driver.nom}` : "—"}
                </strong>
              </div>

              <div>
                <span>CIN</span>
                <strong>{driver?.cin || "—"}</strong>
              </div>

              <div>
                <span>Téléphone</span>
                <strong>{driver?.telephone || "—"}</strong>
              </div>
            </div>
          </div>
        </section>

        {missionError && (
          <div className="ambulance-mission-error" role="alert">
            {missionError}
          </div>
        )}

        {/* MISSION CARD */}

        <section className="ambulance-status-card" aria-live="polite">
          <div className="ambulance-status-card__header">
            <span className="ambulance-status-card__eyebrow">
              ÉTAT DE LA MISSION
            </span>

            <span
              className={`ambulance-status-badge ambulance-status-badge--${missionStatus}`}
            >
              <span className="ambulance-status-badge__dot" />

              {missionLoading
                ? "Chargement..."
                : missionStatus === "active"
                  ? "Mission active"
                  : missionStatus === "completed"
                    ? "Mission terminée"
                    : "En attente"}
            </span>
          </div>

          {/* MAIN STATUS */}

          <div className="ambulance-status-card__main">
            <div
              className={`ambulance-status-symbol ambulance-status-symbol--${missionStatus}`}
            >
              <Siren size={27} strokeWidth={1.7} />
            </div>

            <h2>
              {missionStatus === "active"
                ? "Intervention en cours"
                : missionStatus === "completed"
                  ? "Mission terminée"
                  : "Aucune mission en cours"}
            </h2>

            <p>
              {missionStatus === "active"
                ? "Les informations de votre intervention sont transmises automatiquement."
                : missionStatus === "completed"
                  ? "L'intervention a été clôturée."
                  : "En attente d'une mission transmise par le système de régulation."}
            </p>
          </div>

          {/* MISSION DETAILS */}

          {/* MISSION DETAILS */}

          {currentMission?.id_mission && (
            <div className="ambulance-mission-details">
              <div className="ambulance-mission-details__item">
                <span>Référence de la mission</span>

                <strong>
                  MISSION-{String(currentMission.id_mission).padStart(3, "0")}
                </strong>
              </div>

              <div className="ambulance-mission-details__item">
                <span>Date de début</span>

                <strong>{formatMissionDate(currentMission.date_debut)}</strong>
              </div>

              {currentMission.date_fin && (
                <div className="ambulance-mission-details__item">
                  <span>Date de fin</span>

                  <strong>{formatMissionDate(currentMission.date_fin)}</strong>
                </div>
              )}

              <div className="ambulance-mission-details__item">
                <span>Position de départ</span>

                <strong>
                  {formatCoordinates(
                    currentMission.latitude_depart,
                    currentMission.longitude_depart,
                  )}
                </strong>
              </div>

              {missionStatus === "completed" && (
                <div className="ambulance-mission-details__item">
                  <span>Position d'arrivée</span>

                  <strong>
                    {formatCoordinates(
                      currentMission.latitude_fin,
                      currentMission.longitude_fin,
                    )}
                  </strong>
                </div>
              )}
            </div>
          )}

          {/* READ-ONLY URGENCY */}

          {isMissionActive && (
            <section className="ambulance-urgency-section">
              <div className="ambulance-urgency-section__heading">
                <div>
                  <span className="ambulance-urgency-section__eyebrow">
                    NIVEAU D'URGENCE
                  </span>

                  <h3>Priorité de circulation</h3>
                </div>

                <span
                  className={`ambulance-urgency-current ambulance-urgency-current--${currentUrgency.className}`}
                >
                  {currentUrgency.label}
                </span>
              </div>

              <p className="ambulance-urgency-description">
                {currentUrgency.description} · Mis à jour automatiquement
              </p>
            </section>
          )}

          {/* GPS STATUS */}

          <div className="ambulance-status-card__details">
            <GpsStatus position={gpsPosition} />
          </div>

          {/* TEMPORARY TEST ACTIONS — KEPT */}

          {SHOW_TEMPORARY_MISSION_BUTTONS && (
            <div className="ambulance-status-card__footer">
              <div className="ambulance-test-controls">
                <span className="ambulance-test-controls__label">
                  COMMANDES DE TEST TEMPORAIRES
                </span>

                {isMissionActive ? (
                  <div className="ambulance-test-controls__actions">
                    <button
                      type="button"
                      className="ambulance-mission-button ambulance-mission-button--start"
                      onClick={handleSimulateRoute}
                      disabled={missionActionLoading || simulationCompleted}
                    >
                      <MapPin size={16} />

                      <span>
                        {missionActionLoading
                          ? "Déplacement en cours..."
                          : simulationCompleted
                            ? "Trajet simulé"
                            : "Simuler le trajet"}
                      </span>
                    </button>

                    <button
                      type="button"
                      className="ambulance-mission-button ambulance-mission-button--end"
                      onClick={handleFinishMission}
                      disabled={missionActionLoading || missionLoading}
                    >
                      <Square size={16} />

                      <span>
                        {missionActionLoading
                          ? "Veuillez patienter..."
                          : "Terminer la mission"}
                      </span>
                    </button>
                  </div>
                ) : (
                  <div className="ambulance-test-controls__actions">
                    <label className="ambulance-test-fire-selector">
                      <span>Feu du trajet</span>

                      <select
                        value={selectedFireId}
                        onChange={(event) =>
                          setSelectedFireId(event.target.value)
                        }
                        disabled={missionActionLoading || missionLoading}
                      >
                        {Object.values(TEST_ROUTES).map((route) => (
                          <option key={route.id_feu} value={route.id_feu}>
                            {route.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      className="ambulance-mission-button ambulance-mission-button--start"
                      onClick={() => handleStartMission("NORMALE")}
                      disabled={missionActionLoading || missionLoading}
                    >
                      <Play size={16} />

                      <span>
                        {missionActionLoading
                          ? "Veuillez patienter..."
                          : "Démarrer · Normale"}
                      </span>
                    </button>

                    <button
                      type="button"
                      className="ambulance-mission-button ambulance-mission-button--start ambulance-mission-button--critical"
                      onClick={() => handleStartMission("CRITIQUE")}
                      disabled={missionActionLoading || missionLoading}
                    >
                      <Siren size={16} />

                      <span>
                        {missionActionLoading
                          ? "Veuillez patienter..."
                          : "Démarrer · Critique"}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* OPTIONAL DESCRIPTION DIALOG */}

      {finishModalOpen && (
        <div className="ambulance-modal-overlay">
          <section
            className="ambulance-modal ambulance-finish-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ambulance-finish-title"
          >
            <div className="ambulance-modal__icon">
              <Siren size={21} strokeWidth={1.8} />
            </div>

            <h2 id="ambulance-finish-title">Compte rendu de la mission</h2>

            <p>
              Vous pouvez ajouter une description concernant cette intervention.
              Ce commentaire est facultatif.
            </p>

            <div className="ambulance-finish-description">
              <label htmlFor="mission-description">
                Description de la mission
              </label>

              <textarea
                id="mission-description"
                value={finishDescription}
                onChange={(event) => {
                  setFinishDescription(event.target.value);
                  setFinishError("");
                }}
                placeholder="Écrivez ici les informations importantes concernant l'intervention..."
                rows={5}
                maxLength={5000}
                disabled={missionActionLoading}
              />

              <span>{finishDescription.length}/5000 caractères</span>
            </div>

            {finishError && (
              <div className="ambulance-mission-error" role="alert">
                {finishError}
              </div>
            )}

            <div className="ambulance-modal__actions">
              <button
                type="button"
                className="ambulance-modal__button ambulance-modal__button--cancel"
                onClick={handleDismissFinishModal}
                disabled={missionActionLoading}
              >
                Ignorer
              </button>

              <button
                type="button"
                className="ambulance-modal__button ambulance-modal__button--confirm"
                onClick={handleSaveMissionDescription}
                disabled={missionActionLoading}
              >
                {missionActionLoading
                  ? "Enregistrement..."
                  : finishDescription.trim()
                    ? "Enregistrer"
                    : "Terminer"}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

export default AmbulanceInterface;
