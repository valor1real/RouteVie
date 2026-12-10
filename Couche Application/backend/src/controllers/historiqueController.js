import { db } from "../config/db.js";
import { emitToHospital } from "../config/socket.js";

// ==========================================
// HELPERS
// ==========================================

function parseId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

const ALLOWED_LED_STATES = ["ROUGE", "ORANGE", "VERT"];

// ==========================================
// GET HOSPITAL HISTORY
// GET /api/missions/historique
// ==========================================

export async function getHistorique(req, res) {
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
          h.id_historique,
          h.id_mission,
          h.id_feu,

          DATE_FORMAT(
            h.heure_passage,
            '%Y-%m-%d %H:%i:%s'
          ) AS heure_passage,

          h.led_active,

          m.urgence,
          m.statut_mission,
          m.id_ambulance,

          a.matricule,

          f.sens,
          f.latitude,
          f.longitude,
          f.id_carrefour,

          c.nom_carrefour

        FROM historique AS h

        INNER JOIN mission AS m
          ON m.id_mission = h.id_mission

        INNER JOIN feu_tricolore AS f
          ON f.id_feu = h.id_feu

        LEFT JOIN ambulance AS a
          ON a.id_hopital = m.id_hopital
          AND a.id_ambulance = m.id_ambulance

        LEFT JOIN carrefour AS c
          ON c.id_carrefour = f.id_carrefour

        WHERE m.id_hopital = ?

        ORDER BY
          h.heure_passage DESC,
          h.id_historique DESC
      `,
      [hospitalId],
    );

    const historique = rows.map((row) => ({
      ...row,
      latitude: row.latitude === null ? null : Number(row.latitude),
      longitude: row.longitude === null ? null : Number(row.longitude),
    }));

    return res.status(200).json({
      status: "success",
      count: historique.length,
      historique,
    });
  } catch (error) {
    console.error("Get history error:", error);

    return res.status(500).json({
      status: "error",
      message: "Impossible de récupérer l'historique des feux.",
    });
  }
}

// ==========================================
// RECEIVE NODE-RED TRAFFIC-LIGHT EVENT
// POST /api/mission/historique
// ==========================================

export async function receiveHistoriquePacket(req, res) {
  const idMission = parseId(req.body?.id_mission);
  const idFeu = parseId(req.body?.id_feu);

  const ledActive =
    typeof req.body?.led_active === "string"
      ? req.body.led_active.trim().toUpperCase()
      : null;

  if (!idMission) {
    return res.status(400).json({
      status: "error",
      message: "Identifiant de mission invalide ou manquant.",
    });
  }

  if (!idFeu) {
    return res.status(400).json({
      status: "error",
      message: "Identifiant du feu tricolore invalide ou manquant.",
    });
  }

  if (!ALLOWED_LED_STATES.includes(ledActive)) {
    return res.status(400).json({
      status: "error",
      message: "led_active doit être ROUGE, ORANGE ou VERT.",
    });
  }

  let connection;

  try {
    connection = await db.getConnection();
    await connection.beginTransaction();

    // Find the mission and its hospital. id_mission is globally unique.
    const [missions] = await connection.execute(
      `
        SELECT id_mission, id_hopital
        FROM mission
        WHERE id_mission = ?
        LIMIT 1
        FOR UPDATE
      `,
      [idMission],
    );

    if (missions.length === 0) {
      await connection.rollback();

      return res.status(404).json({
        status: "error",
        message: "Mission introuvable.",
      });
    }

    const [feux] = await connection.execute(
      `
        SELECT id_feu
        FROM feu_tricolore
        WHERE id_feu = ?
        LIMIT 1
      `,
      [idFeu],
    );

    if (feux.length === 0) {
      await connection.rollback();

      return res.status(404).json({
        status: "error",
        message: "Feu tricolore introuvable.",
      });
    }

    // Each insert represents a separate passage/event.
    // heure_passage uses the database DEFAULT CURRENT_TIMESTAMP.
    const [result] = await connection.execute(
      `
        INSERT INTO historique (
          id_mission,
          id_feu,
          led_active
        )
        VALUES (?, ?, ?)
      `,
      [idMission, idFeu, ledActive],
    );

    const [historyRows] = await connection.execute(
      `
        SELECT
          h.id_historique,
          h.id_mission,
          h.id_feu,
          DATE_FORMAT(
            h.heure_passage,
            '%Y-%m-%d %H:%i:%s'
          ) AS heure_passage,
          h.led_active
        FROM historique AS h
        WHERE h.id_historique = ?
        LIMIT 1
      `,
      [result.insertId],
    );

    await connection.commit();

    const historyRecord = historyRows[0];

    emitToHospital(missions[0].id_hopital, "historique:created", {
      ...historyRecord,
      id_hopital: missions[0].id_hopital,
    });

    return res.status(201).json({
      status: "success",
      message: "Passage du feu enregistré.",
      historique: historyRecord,
    });
  } catch (error) {
    if (connection) {
      await connection.rollback().catch(() => {});
    }

    console.error("Save traffic-light history error:", error);

    return res.status(500).json({
      status: "error",
      message: "Impossible d'enregistrer le passage du feu.",
    });
  } finally {
    connection?.release();
  }
}
