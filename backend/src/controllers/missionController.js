import { db } from "../config/db.js";
import { emitToHospital, emitToAmbulance } from "../config/socket.js";

// ==========================================
// HELPERS
// ==========================================

const ALLOWED_URGENCIES = ["NORMALE", "CRITIQUE"];

function parseId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function getUrgency(value) {
  if (typeof value !== "string") return null;

  const urgency = value.trim().toUpperCase();
  return ALLOWED_URGENCIES.includes(urgency) ? urgency : null;
}

function getMissionStatus(value) {
  if (typeof value !== "string") return null;

  const status = value.trim().toUpperCase();

  if (status === "TERMINER") return "FIN";

  return ["DEMARRER", "EN_COURS", "FIN"].includes(status) ? status : null;
}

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
    return { valid: true, coordinates: null };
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
    coordinates: { latitude, longitude },
  };
}

function mapMissionRow(row) {
  return {
    ...row,

    latitude_depart:
      row.latitude_depart === null ? null : Number(row.latitude_depart),

    longitude_depart:
      row.longitude_depart === null ? null : Number(row.longitude_depart),

    latitude_fin: row.latitude_fin === null ? null : Number(row.latitude_fin),

    longitude_fin:
      row.longitude_fin === null ? null : Number(row.longitude_fin),

    latitude: row.latitude === null ? null : Number(row.latitude),

    longitude: row.longitude === null ? null : Number(row.longitude),
  };
}

// ==========================================
// SELECT ONE MISSION
// ==========================================

async function selectMission(executor, idMission, idHopital, idAmbulance) {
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
        m.id_hopital,
        m.id_ambulance,

        m.latitude_depart,
        m.longitude_depart,
        m.latitude_fin,
        m.longitude_fin,
        m.description_mission,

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
    [idMission, idHopital, idAmbulance],
  );

  return rows[0] ? mapMissionRow(rows[0]) : null;
}

// ==========================================
// GET HOSPITAL MISSIONS
// GET /api/missions
// ==========================================

export async function getMissions(req, res) {
  try {
    const hospitalId = parseId(req.auth?.id_hopital);

    if (!hospitalId) {
      return res.status(403).json({
        status: "error",
        message: "Accès réservé à un compte hôpital.",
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
          m.id_hopital,
          m.id_ambulance,

          m.latitude_depart,
          m.longitude_depart,
          m.latitude_fin,
          m.longitude_fin,
          m.description_mission,

          a.matricule,
          a.latitude,
          a.longitude

        FROM mission AS m

        INNER JOIN ambulance AS a
          ON a.id_hopital = m.id_hopital
          AND a.id_ambulance = m.id_ambulance

        WHERE m.id_hopital = ?

        ORDER BY
          m.date_debut DESC,
          m.id_mission DESC
      `,
      [hospitalId],
    );

    const missions = rows.map(mapMissionRow);

    return res.status(200).json({
      status: "success",
      count: missions.length,
      missions,
    });
  } catch (error) {
    console.error("Get missions error:", error);

    return res.status(500).json({
      status: "error",
      message: "Impossible de récupérer les missions.",
    });
  }
}

// ==========================================
// RECEIVE NODE-RED MISSION PACKET
// POST /api/mission
// ==========================================

export async function receiveMissionPacket(req, res) {
  const idHopital = parseId(req.body?.id_hopital);
  const idAmbulance = parseId(req.body?.id_ambulance);
  const statut = getMissionStatus(req.body?.statut);

  if (!idHopital) {
    return res.status(400).json({
      status: "error",
      message: "Identifiant de l'hôpital invalide ou manquant.",
    });
  }

  if (!idAmbulance) {
    return res.status(400).json({
      status: "error",
      message: "Identifiant de l'ambulance invalide.",
    });
  }

  if (!statut) {
    return res.status(400).json({
      status: "error",
      message: "Statut invalide. Valeurs acceptées : DEMARRER, EN_COURS, FIN.",
    });
  }

  const urgencyProvided =
    req.body?.urgence !== undefined && req.body?.urgence !== null;

  const urgence = urgencyProvided ? getUrgency(req.body.urgence) : null;

  if (urgencyProvided && !urgence) {
    return res.status(400).json({
      status: "error",
      message: "L'urgence doit être NORMALE ou CRITIQUE.",
    });
  }

  if (statut === "DEMARRER" && !urgence) {
    return res.status(400).json({
      status: "error",
      message: "L'urgence est obligatoire au démarrage de la mission.",
    });
  }

  const rawMissionId = req.body?.id_mission;

  const idMission =
    rawMissionId === undefined || rawMissionId === null || rawMissionId === ""
      ? null
      : parseId(rawMissionId);

  if (statut !== "DEMARRER" && !idMission) {
    return res.status(400).json({
      status: "error",
      message: "Identifiant de mission invalide ou manquant.",
    });
  }

  if (
    rawMissionId !== undefined &&
    rawMissionId !== null &&
    rawMissionId !== "" &&
    !idMission
  ) {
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

    // ======================================
    // LOCK THE CORRECT AMBULANCE
    // ======================================

    const [ambulances] = await connection.execute(
      `
        SELECT
          id_ambulance,
          id_hopital,
          disponibilite,
          latitude,
          longitude

        FROM ambulance

        WHERE
          id_hopital = ?
          AND id_ambulance = ?

        LIMIT 1
        FOR UPDATE
      `,
      [idHopital, idAmbulance],
    );

    if (ambulances.length === 0) {
      await connection.rollback();

      return res.status(404).json({
        status: "error",
        message: "Ambulance introuvable pour cet hôpital.",
      });
    }

    const ambulance = ambulances[0];

    let missionId = idMission;
    let action = "";
    let missionChanged = false;

    // ======================================
    // DEMARRER
    // ======================================

    if (statut === "DEMARRER") {
      const [activeMissions] = await connection.execute(
        `
          SELECT
            id_mission,
            urgence

          FROM mission

          WHERE
            id_hopital = ?
            AND id_ambulance = ?
            AND statut_mission = 'EN_COURS'

          ORDER BY id_mission DESC
          LIMIT 1
          FOR UPDATE
        `,
        [idHopital, idAmbulance],
      );

      if (activeMissions.length > 0) {
        // A repeated start packet updates the existing mission
        // rather than creating a duplicate.

        missionId = activeMissions[0].id_mission;
        action = "already_active";

        if (urgence !== activeMissions[0].urgence) {
          await connection.execute(
            `
              UPDATE mission

              SET urgence = ?

              WHERE
                id_mission = ?
                AND id_hopital = ?
                AND id_ambulance = ?
            `,
            [urgence, missionId, idHopital, idAmbulance],
          );

          action = "updated";
          missionChanged = true;
        }
      } else {
        if (ambulance.disponibilite !== "DISPONIBLE") {
          await connection.rollback();

          return res.status(409).json({
            status: "error",
            message: "Cette ambulance n'est pas disponible.",
          });
        }

        // The first GPS position received at mission start
        // is saved as the departure position.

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
            idHopital,
            idAmbulance,
            coordinates?.latitude ?? null,
            coordinates?.longitude ?? null,
          ],
        );

        missionId = result.insertId;
        action = "created";
        missionChanged = true;
      }
    } else {
      // ====================================
      // EN_COURS / FIN
      // ====================================

      const [missionRows] = await connection.execute(
        `
          SELECT
            id_mission,
            urgence,
            statut_mission,
            latitude_fin,
            longitude_fin

          FROM mission

          WHERE
            id_mission = ?
            AND id_hopital = ?
            AND id_ambulance = ?

          LIMIT 1
          FOR UPDATE
        `,
        [idMission, idHopital, idAmbulance],
      );

      if (missionRows.length === 0) {
        await connection.rollback();

        return res.status(404).json({
          status: "error",
          message: "Mission introuvable pour cette ambulance et cet hôpital.",
        });
      }

      const currentMission = missionRows[0];

      if (currentMission.statut_mission !== "EN_COURS") {
        if (statut === "FIN" && currentMission.statut_mission === "TERMINEE") {
          // Repeated FIN packets cannot replace an arrival position
          // that has already been saved.

          missionId = currentMission.id_mission;
          action = "already_finished";

          const arrivalCoordinates =
            coordinates ||
            (ambulance.latitude !== null && ambulance.longitude !== null
              ? {
                  latitude: Number(ambulance.latitude),
                  longitude: Number(ambulance.longitude),
                }
              : null);

          if (
            currentMission.latitude_fin === null &&
            currentMission.longitude_fin === null &&
            arrivalCoordinates
          ) {
            await connection.execute(
              `
                UPDATE mission

                SET
                  latitude_fin = ?,
                  longitude_fin = ?

                WHERE
                  id_mission = ?
                  AND id_hopital = ?
                  AND id_ambulance = ?
              `,
              [
                arrivalCoordinates.latitude,
                arrivalCoordinates.longitude,
                missionId,
                idHopital,
                idAmbulance,
              ],
            );

            action = "updated";
            missionChanged = true;
          }
        } else {
          await connection.rollback();

          return res.status(409).json({
            status: "error",
            message: "Cette mission n'est plus en cours.",
          });
        }
      } else if (statut === "FIN") {
        // FIN GPS is used ONLY as the arrival position.
        // It must never become the departure position.

        const arrivalCoordinates =
          coordinates ||
          (ambulance.latitude !== null && ambulance.longitude !== null
            ? {
                latitude: Number(ambulance.latitude),
                longitude: Number(ambulance.longitude),
              }
            : null);

        await connection.execute(
          `
            UPDATE mission

            SET
              urgence = COALESCE(?, urgence),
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
            urgence,
            arrivalCoordinates?.latitude ?? null,
            arrivalCoordinates?.longitude ?? null,
            idMission,
            idHopital,
            idAmbulance,
          ],
        );

        action = "finished";
        missionChanged = true;
      } else {
        // Update urgency when a new value is provided.

        if (urgence !== null && urgence !== currentMission.urgence) {
          await connection.execute(
            `
              UPDATE mission

              SET urgence = ?

              WHERE
                id_mission = ?
                AND id_hopital = ?
                AND id_ambulance = ?
            `,
            [urgence, idMission, idHopital, idAmbulance],
          );

          missionChanged = true;
        }

        action = missionChanged ? "updated" : "in_progress";
      }
    }

    // ======================================
    // UPDATE AMBULANCE'S LAST GPS POSITION
    // ======================================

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
        [coordinates.latitude, coordinates.longitude, idHopital, idAmbulance],
      );

      // Save the first GPS position received DURING the mission
      // as departure. A FIN packet must not fill these fields.

      if (statut !== "FIN") {
        const [departureUpdate] = await connection.execute(
          `
            UPDATE mission

            SET
              latitude_depart = COALESCE(latitude_depart, ?),
              longitude_depart = COALESCE(longitude_depart, ?)

            WHERE
              id_mission = ?
              AND id_hopital = ?
              AND id_ambulance = ?
          `,
          [
            coordinates.latitude,
            coordinates.longitude,
            missionId,
            idHopital,
            idAmbulance,
          ],
        );

        if (departureUpdate.affectedRows > 0 && !missionChanged) {
          missionChanged = true;
          action = "updated";
        }
      }
    }

    // ======================================
    // RETRIEVE UPDATED MISSION
    // ======================================

    const mission = await selectMission(
      connection,
      missionId,
      idHopital,
      idAmbulance,
    );

    if (!mission) {
      throw new Error(
        "Impossible de récupérer la mission après sa mise à jour.",
      );
    }

    await connection.commit();

    // ======================================
    // SOCKET.IO NOTIFICATIONS
    // ======================================

    if (missionChanged) {
      const missionEvent = {
        action:
          action === "created"
            ? "created"
            : action === "finished"
              ? "finished"
              : "updated",

        id_hopital: idHopital,
        id_mission: mission.id_mission,
        id_ambulance: idAmbulance,
        mission,
      };

      emitToHospital(idHopital, "missions:changed", missionEvent);

      emitToAmbulance(idAmbulance, "missions:changed", missionEvent);
    }

    if (coordinates) {
      const locationEvent = {
        id_hopital: idHopital,
        id_ambulance: idAmbulance,
        id_mission: mission.id_mission,
        latitude: coordinates.latitude,
        longitude: coordinates.longitude,
        updated_at: new Date().toISOString(),
      };

      emitToHospital(idHopital, "ambulance:location", locationEvent);

      emitToAmbulance(idAmbulance, "ambulance:location", locationEvent);
    }

    const messages = {
      created: "Mission démarrée avec succès.",
      updated: "Mission mise à jour.",
      already_active: "Cette ambulance possède déjà une mission en cours.",
      in_progress: "Mission en cours.",
      finished: "Mission clôturée avec succès.",
      already_finished: "Cette mission était déjà clôturée.",
    };

    return res.status(action === "created" ? 201 : 200).json({
      status: "success",
      action,
      message: messages[action] || "Paquet de mission traité.",
      mission,
    });
  } catch (error) {
    if (connection) {
      await connection.rollback().catch(() => {});
    }

    console.error("Node-RED mission packet error:", error);

    return res.status(500).json({
      status: "error",
      message: "Impossible de traiter le paquet de mission.",
    });
  } finally {
    connection?.release();
  }
}
