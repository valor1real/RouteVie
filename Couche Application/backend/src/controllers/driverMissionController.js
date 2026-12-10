import { db } from "../config/db.js";
import { emitToHospital } from "../config/socket.js";

// ==========================================
// HELPERS
// ==========================================

function parseId(value) {
  const id = Number(value);

  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function getDriverIdentity(req) {
  const id_hopital = parseId(req.auth?.id_hopital);
  const id_ambulance = parseId(req.auth?.id_ambulance);
  const id_chauffeur = parseId(req.auth?.id_chauffeur);

  if (!id_hopital || !id_ambulance || !id_chauffeur) {
    return null;
  }

  return { id_hopital, id_ambulance, id_chauffeur };
}

const ALLOWED_URGENCIES = ["NORMALE", "CRITIQUE"];
const ALLOWED_LED_STATES = ["ROUGE", "ORANGE", "VERT"];

// ==========================================
// ALLOWED TRAFFIC LIGHTS FOR GPS TESTS
// ==========================================

const ALLOWED_TEST_FIRE_IDS = new Set([1, 2, 3, 4]);

const TEST_FIRE_PASSAGE_RADIUS_METERS = 5;

// ==========================================
// DETECTION ZONE HELPERS
// ==========================================

function getDetectionZone(feu, distance) {
  const suffix = `${distance}m`;

  const rawBounds = {
    latMin: feu[`latmin_zone_${suffix}`],
    latMax: feu[`latmax_zone_${suffix}`],
    longMin: feu[`longmin_zone_${suffix}`],
    longMax: feu[`longmax_zone_${suffix}`],
  };

  const rawValues = Object.values(rawBounds);

  if (
    rawValues.some(
      (value) =>
        value === null || value === undefined || String(value).trim() === "",
    )
  ) {
    return null;
  }

  const zone = {
    latMin: Number(rawBounds.latMin),
    latMax: Number(rawBounds.latMax),
    longMin: Number(rawBounds.longMin),
    longMax: Number(rawBounds.longMax),
  };

  if (
    !Object.values(zone).every(Number.isFinite) ||
    zone.latMin > zone.latMax ||
    zone.longMin > zone.longMax
  ) {
    return null;
  }

  return zone;
}

// Check whether a GPS position is inside a detection rectangle.

function isInsideZone(position, zone) {
  if (!position || !zone) return false;

  return (
    position.latitude >= zone.latMin &&
    position.latitude <= zone.latMax &&
    position.longitude >= zone.longMin &&
    position.longitude <= zone.longMax
  );
}

// Detect a complete crossing even when two GPS updates
// jump from one side of the rectangle to the other.

function segmentIntersectsZone(from, to, zone) {
  if (!from || !to || !zone) return false;

  const x = from.longitude;
  const y = from.latitude;

  const dx = to.longitude - x;
  const dy = to.latitude - y;

  const p = [-dx, dx, -dy, dy];

  const q = [
    x - zone.longMin,
    zone.longMax - x,
    y - zone.latMin,
    zone.latMax - y,
  ];

  let enter = 0;
  let exit = 1;

  for (let i = 0; i < 4; i += 1) {
    if (p[i] === 0) {
      if (q[i] < 0) return false;
      continue;
    }

    const ratio = q[i] / p[i];

    if (p[i] < 0) {
      enter = Math.max(enter, ratio);
    } else {
      exit = Math.min(exit, ratio);
    }

    if (enter > exit) return false;
  }

  return true;
}

// ==========================================
// ACTUAL TRAFFIC-LIGHT PASSAGE DETECTION
// ==========================================

// Calculate the distance between two GPS positions in metres.

function distanceMeters(from, to) {
  if (!from || !to) return Infinity;

  const earthRadius = 6371000;

  const toRadians = (degrees) => (degrees * Math.PI) / 180;

  const lat1 = toRadians(from.latitude);
  const lat2 = toRadians(to.latitude);

  const deltaLat = toRadians(to.latitude - from.latitude);
  const deltaLon = toRadians(to.longitude - from.longitude);

  const a =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLon / 2) ** 2;

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return earthRadius * c;
}

// Detect whether the ambulance's GPS movement passes
// within the actual traffic-light passage radius.
//
// The segment is checked, not only the latest GPS point.
// This prevents missing the passage when an update skips
// over the traffic-light coordinates.

function segmentPassesWithinRadius(from, to, center, radius) {
  if (!to || !center) return false;

  if (!from) {
    return distanceMeters(to, center) <= radius;
  }

  const previousDistance = distanceMeters(from, center);

  // The previous position is already inside the radius.
  // Do not generate another passage event.

  if (previousDistance <= radius) {
    return false;
  }

  // Convert coordinates into local metre-based coordinates.

  const latRadians = (center.latitude * Math.PI) / 180;

  function toLocalMeters(position) {
    return {
      x:
        (position.longitude - center.longitude) * 111320 * Math.cos(latRadians),

      y: (position.latitude - center.latitude) * 110540,
    };
  }

  const a = toLocalMeters(from);
  const b = toLocalMeters(to);

  const dx = b.x - a.x;
  const dy = b.y - a.y;

  const lengthSquared = dx * dx + dy * dy;

  let t = 0;

  if (lengthSquared > 0) {
    t = Math.max(0, Math.min(1, -(a.x * dx + a.y * dy) / lengthSquared));
  }

  const closestX = a.x + t * dx;
  const closestY = a.y + t * dy;

  const minimumDistance = Math.sqrt(closestX * closestX + closestY * closestY);

  return minimumDistance <= radius;
}

// ==========================================
// GPS COORDINATE VALIDATION
// ==========================================

function getCoordinates(body) {
  const gps = body?.gps ?? {};

  const hasLatitude =
    gps.latitude !== undefined &&
    gps.latitude !== null &&
    String(gps.latitude).trim() !== "";

  const hasLongitude =
    gps.longitude !== undefined &&
    gps.longitude !== null &&
    String(gps.longitude).trim() !== "";

  if (!hasLatitude && !hasLongitude) {
    return {
      valid: true,
      coordinates: null,
    };
  }

  if (hasLatitude !== hasLongitude) {
    return {
      valid: false,
      message: "Latitude et longitude doivent être envoyées ensemble.",
    };
  }

  const latitude = Number(gps.latitude);
  const longitude = Number(gps.longitude);

  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    return {
      valid: false,
      message: "Latitude invalide.",
    };
  }

  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    return {
      valid: false,
      message: "Longitude invalide.",
    };
  }

  return {
    valid: true,
    coordinates: {
      latitude,
      longitude,
    },
  };
}

// ==========================================
// SELECT MISSION
// ==========================================

async function selectMission(executor, id_mission, id_hopital, id_ambulance) {
  const [rows] = await executor.execute(
    `
      SELECT
        m.id_mission,
        m.urgence,

        DATE_FORMAT(
          m.date_debut,
          '%Y-%m-%d %H:%i:%s'
        ) AS date_debut,

        DATE_FORMAT(
          m.date_fin,
          '%Y-%m-%d %H:%i:%s'
        ) AS date_fin,

        m.statut_mission,

        m.latitude_depart,
        m.longitude_depart,
        m.latitude_fin,
        m.longitude_fin,
        m.description_mission,

        a.id_hopital,
        a.id_ambulance,
        a.matricule,
        a.latitude,
        a.longitude

      FROM mission AS m

      INNER JOIN ambulance AS a
        ON a.id_hopital = m.id_hopital
        AND a.id_ambulance = m.id_ambulance

      WHERE
        m.id_mission = ?
        AND m.id_hopital = ?
        AND m.id_ambulance = ?

      LIMIT 1
    `,
    [id_mission, id_hopital, id_ambulance],
  );

  if (!rows[0]) return null;

  return {
    ...rows[0],

    latitude_depart:
      rows[0].latitude_depart === null ? null : Number(rows[0].latitude_depart),

    longitude_depart:
      rows[0].longitude_depart === null
        ? null
        : Number(rows[0].longitude_depart),

    latitude_fin:
      rows[0].latitude_fin === null ? null : Number(rows[0].latitude_fin),

    longitude_fin:
      rows[0].longitude_fin === null ? null : Number(rows[0].longitude_fin),

    latitude: rows[0].latitude === null ? null : Number(rows[0].latitude),

    longitude: rows[0].longitude === null ? null : Number(rows[0].longitude),
  };
}

// ==========================================
// GET CURRENT DRIVER MISSION
// GET /api/driver/missions/current
// ==========================================

export async function getCurrentDriverMission(req, res) {
  try {
    const identity = getDriverIdentity(req);

    if (!identity) {
      return res.status(401).json({
        status: "error",
        message: "Session chauffeur invalide.",
      });
    }

    const [rows] = await db.execute(
      `
        SELECT
          m.id_mission,
          m.urgence,

          DATE_FORMAT(
            m.date_debut,
            '%Y-%m-%d %H:%i:%s'
          ) AS date_debut,

          DATE_FORMAT(
            m.date_fin,
            '%Y-%m-%d %H:%i:%s'
          ) AS date_fin,

          m.statut_mission,

          m.latitude_depart,
          m.longitude_depart,
          m.latitude_fin,
          m.longitude_fin,
          m.description_mission,

          a.id_hopital,
          a.id_ambulance,
          a.matricule,
          a.latitude,
          a.longitude

        FROM mission AS m

        INNER JOIN ambulance AS a
          ON a.id_hopital = m.id_hopital
          AND a.id_ambulance = m.id_ambulance

        WHERE
          m.id_hopital = ?
          AND m.id_ambulance = ?
          AND a.statut_connexion = 'EN_LIGNE'
          AND m.statut_mission = 'EN_COURS'

        ORDER BY
          m.date_debut DESC,
          m.id_mission DESC

        LIMIT 1
      `,
      [identity.id_hopital, identity.id_ambulance],
    );

    const mission = rows[0]
      ? {
          ...rows[0],

          latitude_depart:
            rows[0].latitude_depart === null
              ? null
              : Number(rows[0].latitude_depart),

          longitude_depart:
            rows[0].longitude_depart === null
              ? null
              : Number(rows[0].longitude_depart),

          latitude_fin:
            rows[0].latitude_fin === null ? null : Number(rows[0].latitude_fin),

          longitude_fin:
            rows[0].longitude_fin === null
              ? null
              : Number(rows[0].longitude_fin),

          latitude: rows[0].latitude === null ? null : Number(rows[0].latitude),

          longitude:
            rows[0].longitude === null ? null : Number(rows[0].longitude),
        }
      : null;

    return res.status(200).json({
      status: "success",
      mission,
    });
  } catch (error) {
    console.error("Get current driver mission error:", error);

    return res.status(500).json({
      status: "error",
      message: "Impossible de récupérer la mission actuelle.",
    });
  }
}

// ==========================================
// TEMPORARY TEST: START MISSION
// POST /api/driver/missions/test/start
// ==========================================

export async function startTestMission(req, res) {
  const identity = getDriverIdentity(req);

  if (!identity) {
    return res.status(401).json({
      status: "error",
      message: "Session chauffeur invalide.",
    });
  }

  const urgence =
    req.body?.urgence === undefined
      ? "NORMALE"
      : typeof req.body.urgence === "string"
        ? req.body.urgence.trim().toUpperCase()
        : null;

  if (!ALLOWED_URGENCIES.includes(urgence)) {
    return res.status(400).json({
      status: "error",
      message: "L'urgence doit être NORMALE ou CRITIQUE.",
    });
  }

  const coordinateValidation = getCoordinates(req.body);

  if (!coordinateValidation.valid) {
    return res.status(400).json({
      status: "error",
      message: coordinateValidation.message,
    });
  }

  const coordinates = coordinateValidation.coordinates;

  let connection;

  try {
    connection = await db.getConnection();
    await connection.beginTransaction();

    const [ambulances] = await connection.execute(
      `
        SELECT
          id_hopital,
          id_ambulance,
          disponibilite,
          statut_connexion,
          latitude,
          longitude

        FROM ambulance

        WHERE
          id_hopital = ?
          AND id_ambulance = ?

        LIMIT 1
        FOR UPDATE
      `,
      [identity.id_hopital, identity.id_ambulance],
    );

    if (ambulances.length === 0) {
      await connection.rollback();

      return res.status(404).json({
        status: "error",
        message: "Ambulance introuvable.",
      });
    }

    const ambulance = ambulances[0];

    if (ambulance.statut_connexion !== "EN_LIGNE") {
      await connection.rollback();

      return res.status(403).json({
        status: "error",
        message: "L'ambulance n'est pas connectée.",
      });
    }

    if (ambulance.disponibilite !== "DISPONIBLE") {
      await connection.rollback();

      return res.status(409).json({
        status: "error",
        message: "Cette ambulance n'est pas disponible.",
      });
    }

    const [activeMissions] = await connection.execute(
      `
        SELECT id_mission

        FROM mission

        WHERE
          id_hopital = ?
          AND id_ambulance = ?
          AND statut_mission = 'EN_COURS'

        LIMIT 1
        FOR UPDATE
      `,
      [identity.id_hopital, identity.id_ambulance],
    );

    if (activeMissions.length > 0) {
      await connection.rollback();

      return res.status(409).json({
        status: "error",
        message: "Une mission est déjà en cours pour cette ambulance.",
      });
    }

    // Update live ambulance position when GPS is supplied.

    if (coordinates) {
      await connection.execute(
        `
          UPDATE ambulance

          SET
            latitude = ?,
            longitude = ?

          WHERE
            id_hopital = ?
            AND id_ambulance = ?
        `,
        [
          coordinates.latitude,
          coordinates.longitude,
          identity.id_hopital,
          identity.id_ambulance,
        ],
      );
    }

    // Use submitted GPS first.
    // Otherwise, use the ambulance's latest saved position.

    const hasSavedPosition =
      ambulance.latitude !== null && ambulance.longitude !== null;

    const latitudeDepart = coordinates
      ? coordinates.latitude
      : hasSavedPosition
        ? Number(ambulance.latitude)
        : null;

    const longitudeDepart = coordinates
      ? coordinates.longitude
      : hasSavedPosition
        ? Number(ambulance.longitude)
        : null;

    const [result] = await connection.execute(
      `
        INSERT INTO mission (
          urgence,
          id_hopital,
          id_ambulance,
          latitude_depart,
          longitude_depart
        )
        VALUES (?, ?, ?, ?, ?)
      `,
      [
        urgence,
        identity.id_hopital,
        identity.id_ambulance,
        latitudeDepart,
        longitudeDepart,
      ],
    );

    const mission = await selectMission(
      connection,
      result.insertId,
      identity.id_hopital,
      identity.id_ambulance,
    );

    if (!mission) {
      throw new Error("Unable to retrieve the newly created mission.");
    }

    await connection.commit();

    emitToHospital(identity.id_hopital, "missions:changed", {
      action: "created",
      id_mission: mission.id_mission,
      id_hopital: identity.id_hopital,
      id_ambulance: identity.id_ambulance,
      mission,
    });

    if (mission.latitude !== null && mission.longitude !== null) {
      emitToHospital(identity.id_hopital, "ambulance:location", {
        id_hopital: identity.id_hopital,
        id_ambulance: identity.id_ambulance,
        id_mission: mission.id_mission,
        latitude: mission.latitude,
        longitude: mission.longitude,
        updated_at: new Date().toISOString(),
      });
    }

    return res.status(201).json({
      status: "success",
      action: "created",
      message: "Mission de test démarrée avec succès.",
      mission,
    });
  } catch (error) {
    if (connection) {
      await connection.rollback().catch(() => {});
    }

    console.error("Start test mission error:", error);

    return res.status(500).json({
      status: "error",
      message: "Impossible de démarrer la mission de test.",
    });
  } finally {
    connection?.release();
  }
}

// ==========================================
// TEMPORARY TEST: UPDATE LIVE GPS POSITION
// POST /api/driver/missions/test/location
// ==========================================

export async function updateTestMissionLocation(req, res) {
  const identity = getDriverIdentity(req);
  const id_mission = parseId(req.body?.id_mission);
  const requestedFireId = parseId(req.body?.id_feu);

  if (!identity) {
    return res.status(401).json({
      status: "error",
      message: "Session chauffeur invalide.",
    });
  }

  if (!id_mission) {
    return res.status(400).json({
      status: "error",
      message: "Identifiant de mission invalide.",
    });
  }

  if (!requestedFireId || !ALLOWED_TEST_FIRE_IDS.has(requestedFireId)) {
    return res.status(400).json({
      status: "error",
      message: "Identifiant du feu invalide. Valeurs acceptées : 1, 2, 3 ou 4.",
    });
  }

  const coordinateValidation = getCoordinates(req.body);

  if (!coordinateValidation.valid || !coordinateValidation.coordinates) {
    return res.status(400).json({
      status: "error",
      message:
        coordinateValidation.message ||
        "Les coordonnées GPS sont obligatoires.",
    });
  }

  const coordinates = coordinateValidation.coordinates;

  const ledActive =
    typeof req.body?.led_active === "string"
      ? req.body.led_active.trim().toUpperCase()
      : "VERT";

  if (!ALLOWED_LED_STATES.includes(ledActive)) {
    return res.status(400).json({
      status: "error",
      message: "État LED invalide.",
    });
  }

  let connection;

  try {
    connection = await db.getConnection();
    await connection.beginTransaction();

    // ======================================
    // LOCK AMBULANCE AND GET PREVIOUS GPS
    // ======================================

    const [ambulances] = await connection.execute(
      `
        SELECT
          id_ambulance,
          statut_connexion,
          latitude,
          longitude

        FROM ambulance

        WHERE
          id_hopital = ?
          AND id_ambulance = ?

        LIMIT 1
        FOR UPDATE
      `,
      [identity.id_hopital, identity.id_ambulance],
    );

    if (ambulances.length === 0) {
      await connection.rollback();

      return res.status(404).json({
        status: "error",
        message: "Ambulance introuvable.",
      });
    }

    const ambulance = ambulances[0];

    if (ambulance.statut_connexion !== "EN_LIGNE") {
      await connection.rollback();

      return res.status(403).json({
        status: "error",
        message: "L'ambulance n'est pas connectée.",
      });
    }

    // ======================================
    // VERIFY ACTIVE MISSION
    // ======================================

    const [missions] = await connection.execute(
      `
        SELECT
          id_mission,
          statut_mission

        FROM mission

        WHERE
          id_mission = ?
          AND id_hopital = ?
          AND id_ambulance = ?

        LIMIT 1
        FOR UPDATE
      `,
      [id_mission, identity.id_hopital, identity.id_ambulance],
    );

    if (missions.length === 0) {
      await connection.rollback();

      return res.status(404).json({
        status: "error",
        message: "Mission introuvable pour cette ambulance.",
      });
    }

    if (missions[0].statut_mission !== "EN_COURS") {
      await connection.rollback();

      return res.status(409).json({
        status: "error",
        message: "La mission n'est plus en cours.",
      });
    }

    // ======================================
    // RETRIEVE THE SELECTED TRAFFIC LIGHT
    // ======================================

    // The frontend sends the selected id_feu.
    // Coordinates and detection zones are retrieved from MySQL.

    const [feux] = await connection.execute(
      `
    SELECT
      id_feu,
      latitude,
      longitude,
      sens,

      latmin_zone_300m,
      latmax_zone_300m,
      longmin_zone_300m,
      longmax_zone_300m,

      latmin_zone_700m,
      latmax_zone_700m,
      longmin_zone_700m,
      longmax_zone_700m

    FROM feu_tricolore

    WHERE id_feu = ?

    LIMIT 1
  `,
      [requestedFireId],
    );

    if (feux.length === 0) {
      await connection.rollback();

      return res.status(404).json({
        status: "error",
        message: `FEU-${String(requestedFireId).padStart(3, "0")} introuvable.`,
      });
    }

    const feu = feux[0];
    const id_feu = Number(feu.id_feu);

    const trafficLightPosition = {
      latitude: Number(feu.latitude),
      longitude: Number(feu.longitude),
    };

    if (
      !Number.isFinite(trafficLightPosition.latitude) ||
      !Number.isFinite(trafficLightPosition.longitude)
    ) {
      await connection.rollback();

      return res.status(500).json({
        status: "error",
        message: "Les coordonnées du feu sélectionné sont invalides.",
      });
    }

    // Retrieve both detection zones directly from MySQL.

    const zone700 = getDetectionZone(feu, 700);
    const zone300 = getDetectionZone(feu, 300);

    if (!zone700 || !zone300) {
      await connection.rollback();

      return res.status(500).json({
        status: "error",
        message:
          "Les zones de détection du feu sélectionné sont absentes ou invalides.",
      });
    }

    // ======================================
    // PREVIOUS GPS POSITION
    // ======================================

    const previousPosition =
      ambulance.latitude !== null && ambulance.longitude !== null
        ? {
            latitude: Number(ambulance.latitude),
            longitude: Number(ambulance.longitude),
          }
        : null;

    // ======================================
    // 700 METRES ZONE
    // ======================================

    const wasInside700 = isInsideZone(previousPosition, zone700);

    const isInside700 = isInsideZone(coordinates, zone700);

    const crossed700 = segmentIntersectsZone(
      previousPosition,
      coordinates,
      zone700,
    );

    const entered700 = !wasInside700 && (isInside700 || crossed700);

    // ======================================
    // 300 METRES ZONE
    // ======================================

    const wasInside300 = isInsideZone(previousPosition, zone300);

    const isInside300 = isInsideZone(coordinates, zone300);

    const crossed300 = segmentIntersectsZone(
      previousPosition,
      coordinates,
      zone300,
    );

    const entered300 = !wasInside300 && (isInside300 || crossed300);

    // ======================================
    // ACTUAL PASSAGE THROUGH THE SELECTED TRAFFIC LIGHT
    // ======================================

    const distanceToFeu = distanceMeters(coordinates, trafficLightPosition);

    const passedFeu = segmentPassesWithinRadius(
      previousPosition,
      coordinates,
      trafficLightPosition,
      TEST_FIRE_PASSAGE_RADIUS_METERS,
    );

    // ======================================
    // UPDATE AMBULANCE POSITION
    // ======================================

    await connection.execute(
      `
        UPDATE ambulance

        SET
          latitude = ?,
          longitude = ?

        WHERE
          id_hopital = ?
          AND id_ambulance = ?
      `,
      [
        coordinates.latitude,
        coordinates.longitude,
        identity.id_hopital,
        identity.id_ambulance,
      ],
    );

    // ==========================================
    // SAVE HISTORY AT THE ACTUAL TRAFFIC LIGHT
    // ==========================================

    let historyRecord = null;

    if (passedFeu) {
      // Check whether this mission has already recorded
      // its passage through this traffic light.

      const [existingHistory] = await connection.execute(
        `
      SELECT id_historique

      FROM historique

      WHERE
        id_mission = ?
        AND id_feu = ?

      LIMIT 1
      FOR UPDATE
    `,
        [id_mission, id_feu],
      );

      // Insert only once per mission and traffic light.

      if (existingHistory.length === 0) {
        const [result] = await connection.execute(
          `
        INSERT INTO historique (
          id_mission,
          id_feu,
          led_active
        )
        VALUES (?, ?, ?)
      `,
          [id_mission, id_feu, ledActive],
        );

        const [historyRows] = await connection.execute(
          `
        SELECT
          id_historique,
          id_mission,
          id_feu,

          DATE_FORMAT(
            heure_passage,
            '%Y-%m-%d %H:%i:%s'
          ) AS heure_passage,

          led_active

        FROM historique

        WHERE id_historique = ?

        LIMIT 1
      `,
          [result.insertId],
        );

        historyRecord = historyRows[0] || null;
      }
    }

    // ======================================
    // RETRIEVE UPDATED MISSION
    // ======================================

    const mission = await selectMission(
      connection,
      id_mission,
      identity.id_hopital,
      identity.id_ambulance,
    );

    if (!mission) {
      throw new Error("Impossible de récupérer la mission.");
    }

    await connection.commit();

    // ======================================
    // SOCKET: UPDATE LIVE MAP
    // ======================================

    emitToHospital(identity.id_hopital, "ambulance:location", {
      id_hopital: identity.id_hopital,
      id_ambulance: identity.id_ambulance,
      id_mission,
      latitude: coordinates.latitude,
      longitude: coordinates.longitude,
      updated_at: new Date().toISOString(),
    });

    // ======================================
    // SOCKET: UPDATE HISTORY PAGE
    // ======================================

    if (historyRecord) {
      emitToHospital(identity.id_hopital, "historique:created", {
        ...historyRecord,
        id_hopital: identity.id_hopital,
        id_ambulance: identity.id_ambulance,
      });
    }

    // ======================================
    // API RESPONSE
    // ======================================

    return res.status(200).json({
      status: "success",
      message: "Position GPS mise à jour.",
      mission,

      feu: {
        id_feu,
        latitude: trafficLightPosition.latitude,
        longitude: trafficLightPosition.longitude,
        sens: feu.sens,
      },

      zones_detected: {
        zone_700m: entered700,
        zone_300m: entered300,
      },

      inside_zones: {
        zone_700m: isInside700,
        zone_300m: isInside300,
      },

      passed_feu: passedFeu,

      distance_to_feu_m: Number(distanceToFeu.toFixed(2)),

      // Backward compatibility with the previous response.
      zone_detected: entered300,

      historique: historyRecord,
    });
  } catch (error) {
    if (connection) {
      await connection.rollback().catch(() => {});
    }

    console.error("Test GPS location error:", error);

    return res.status(500).json({
      status: "error",
      message: "Impossible de mettre à jour la position GPS.",
    });
  } finally {
    connection?.release();
  }
}

// ==========================================
// TEMPORARY TEST: FINISH MISSION
// POST /api/driver/missions/test/finish
// ==========================================

export async function finishTestMission(req, res) {
  const identity = getDriverIdentity(req);
  const id_mission = parseId(req.body?.id_mission);

  if (!identity) {
    return res.status(401).json({
      status: "error",
      message: "Session chauffeur invalide.",
    });
  }

  if (!id_mission) {
    return res.status(400).json({
      status: "error",
      message: "Identifiant de mission invalide.",
    });
  }

  const coordinateValidation = getCoordinates(req.body);

  if (!coordinateValidation.valid) {
    return res.status(400).json({
      status: "error",
      message: coordinateValidation.message,
    });
  }

  const coordinates = coordinateValidation.coordinates;

  let connection;

  try {
    connection = await db.getConnection();
    await connection.beginTransaction();

    const [ambulances] = await connection.execute(
      `
        SELECT
          id_ambulance,
          statut_connexion,
          latitude,
          longitude

        FROM ambulance

        WHERE
          id_hopital = ?
          AND id_ambulance = ?

        LIMIT 1
        FOR UPDATE
      `,
      [identity.id_hopital, identity.id_ambulance],
    );

    if (ambulances.length === 0) {
      await connection.rollback();

      return res.status(404).json({
        status: "error",
        message: "Ambulance introuvable.",
      });
    }

    const ambulance = ambulances[0];

    if (ambulance.statut_connexion !== "EN_LIGNE") {
      await connection.rollback();

      return res.status(403).json({
        status: "error",
        message: "L'ambulance n'est pas connectée.",
      });
    }

    const [missions] = await connection.execute(
      `
        SELECT
          id_mission,
          statut_mission

        FROM mission

        WHERE
          id_mission = ?
          AND id_hopital = ?
          AND id_ambulance = ?

        LIMIT 1
        FOR UPDATE
      `,
      [id_mission, identity.id_hopital, identity.id_ambulance],
    );

    if (missions.length === 0) {
      await connection.rollback();

      return res.status(404).json({
        status: "error",
        message: "Mission introuvable pour cette ambulance.",
      });
    }

    if (missions[0].statut_mission !== "EN_COURS") {
      await connection.rollback();

      return res.status(409).json({
        status: "error",
        message: "Cette mission est déjà terminée.",
      });
    }

    // Use submitted GPS first.
    // Otherwise, use the ambulance's latest saved GPS position.

    const hasSavedPosition =
      ambulance.latitude !== null && ambulance.longitude !== null;

    const latitudeFin = coordinates
      ? coordinates.latitude
      : hasSavedPosition
        ? Number(ambulance.latitude)
        : null;

    const longitudeFin = coordinates
      ? coordinates.longitude
      : hasSavedPosition
        ? Number(ambulance.longitude)
        : null;

    // Refresh the ambulance's latest position when GPS is supplied.

    if (coordinates) {
      await connection.execute(
        `
          UPDATE ambulance

          SET
            latitude = ?,
            longitude = ?

          WHERE
            id_hopital = ?
            AND id_ambulance = ?
        `,
        [
          coordinates.latitude,
          coordinates.longitude,
          identity.id_hopital,
          identity.id_ambulance,
        ],
      );
    }

    // Completion does not depend on the driver's description.

    await connection.execute(
      `
        UPDATE mission

        SET
          statut_mission = 'TERMINEE',
          date_fin = CURRENT_TIMESTAMP,
          latitude_fin = ?,
          longitude_fin = ?

        WHERE
          id_mission = ?
          AND id_hopital = ?
          AND id_ambulance = ?
      `,
      [
        latitudeFin,
        longitudeFin,
        id_mission,
        identity.id_hopital,
        identity.id_ambulance,
      ],
    );

    const mission = await selectMission(
      connection,
      id_mission,
      identity.id_hopital,
      identity.id_ambulance,
    );

    if (!mission) {
      throw new Error("Unable to retrieve the completed mission.");
    }

    await connection.commit();

    emitToHospital(identity.id_hopital, "missions:changed", {
      action: "finished",
      id_mission,
      id_hopital: identity.id_hopital,
      id_ambulance: identity.id_ambulance,
      mission,
    });

    return res.status(200).json({
      status: "success",
      action: "finished",
      message: "Mission de test terminée avec succès.",
      mission,
    });
  } catch (error) {
    if (connection) {
      await connection.rollback().catch(() => {});
    }

    console.error("Finish test mission error:", error);

    return res.status(500).json({
      status: "error",
      message: "Impossible de terminer la mission de test.",
    });
  } finally {
    connection?.release();
  }
}

// ==========================================
// SAVE OPTIONAL DESCRIPTION
// PATCH /api/driver/missions/:id/description
// ==========================================

export async function saveMissionDescription(req, res) {
  const identity = getDriverIdentity(req);
  const id_mission = parseId(req.params?.id);

  if (!identity) {
    return res.status(401).json({
      status: "error",
      message: "Session chauffeur invalide.",
    });
  }

  if (!id_mission) {
    return res.status(400).json({
      status: "error",
      message: "Identifiant de mission invalide.",
    });
  }

  const rawDescription = req.body?.description_mission;

  if (typeof rawDescription !== "string") {
    return res.status(400).json({
      status: "error",
      message: "La description doit être une chaîne de caractères.",
    });
  }

  const description = rawDescription.trim();

  if (description.length > 5000) {
    return res.status(400).json({
      status: "error",
      message: "La description ne doit pas dépasser 5000 caractères.",
    });
  }

  try {
    const [result] = await db.execute(
      `
        UPDATE mission

        SET description_mission = ?

        WHERE
          id_mission = ?
          AND id_hopital = ?
          AND id_ambulance = ?
          AND statut_mission = 'TERMINEE'
      `,
      [
        description || null,
        id_mission,
        identity.id_hopital,
        identity.id_ambulance,
      ],
    );

    // MySQL may report zero changed rows when the value is unchanged.
    // Verify that the mission exists and is completed.

    if (result.affectedRows === 0) {
      const [missions] = await db.execute(
        `
          SELECT
            id_mission,
            statut_mission

          FROM mission

          WHERE
            id_mission = ?
            AND id_hopital = ?
            AND id_ambulance = ?

          LIMIT 1
        `,
        [id_mission, identity.id_hopital, identity.id_ambulance],
      );

      if (missions.length === 0) {
        return res.status(404).json({
          status: "error",
          message: "Mission introuvable pour cette ambulance.",
        });
      }

      if (missions[0].statut_mission !== "TERMINEE") {
        return res.status(409).json({
          status: "error",
          message:
            "La mission doit être terminée avant d'enregistrer sa description.",
        });
      }
    }

    const mission = await selectMission(
      db,
      id_mission,
      identity.id_hopital,
      identity.id_ambulance,
    );

    emitToHospital(identity.id_hopital, "missions:changed", {
      action: "report_updated",
      id_mission,
      id_hopital: identity.id_hopital,
      id_ambulance: identity.id_ambulance,
      mission,
    });

    return res.status(200).json({
      status: "success",
      message: "Description de la mission enregistrée.",
      mission,
    });
  } catch (error) {
    console.error("Save mission description error:", error);

    return res.status(500).json({
      status: "error",
      message: "Impossible d'enregistrer la description de la mission.",
    });
  }
}
