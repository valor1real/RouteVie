import { db } from "../config/db.js";

// ==========================================
// HELPERS
// ==========================================

function parseId(value) {
  const id = Number(value);

  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [year, month, day] = value.split("-").map(Number);

  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function toNullableNumber(value) {
  return value === null || value === undefined ? null : Number(value);
}

// ==========================================
// GET HOSPITAL AMBULANCES
// GET /api/missions/journal/ambulances
// ==========================================

export async function getJournalAmbulances(req, res) {
  try {
    const id_hopital = parseId(req.auth?.id_hopital);

    if (!id_hopital) {
      return res.status(403).json({
        status: "error",
        message: "Accès réservé à un compte hôpital.",
      });
    }

    const [ambulances] = await db.execute(
      `
        SELECT
          id_ambulance,
          matricule,
          disponibilite,
          statut_connexion

        FROM ambulance

        WHERE id_hopital = ?

        ORDER BY id_ambulance ASC
      `,
      [id_hopital],
    );

    return res.status(200).json({
      status: "success",
      count: ambulances.length,
      ambulances,
    });
  } catch (error) {
    console.error("Get journal ambulances error:", error);

    return res.status(500).json({
      status: "error",
      message: "Impossible de récupérer les ambulances.",
    });
  }
}

// ==========================================
// GET AMBULANCE JOURNAL
// GET /api/missions/journal/ambulance/:id
//
// Query parameters:
// date_debut=YYYY-MM-DD
// date_fin=YYYY-MM-DD
// ==========================================

export async function getAmbulanceJournal(req, res) {
  const id_hopital = parseId(req.auth?.id_hopital);
  const id_ambulance = parseId(req.params?.id);

  const date_debut = req.query?.date_debut;
  const date_fin = req.query?.date_fin;

  // ========================================
  // VALIDATE HOSPITAL + AMBULANCE
  // ========================================

  if (!id_hopital) {
    return res.status(403).json({
      status: "error",
      message: "Accès réservé à un compte hôpital.",
    });
  }

  if (!id_ambulance) {
    return res.status(400).json({
      status: "error",
      message: "Identifiant de l'ambulance invalide.",
    });
  }

  // ========================================
  // VALIDATE DATES
  // ========================================

  if (!isValidDate(date_debut) || !isValidDate(date_fin)) {
    return res.status(400).json({
      status: "error",
      message: "Les dates fournies sont invalides.",
    });
  }

  if (date_debut > date_fin) {
    return res.status(400).json({
      status: "error",
      message: "La date de début doit précéder la date de fin.",
    });
  }

  try {
    // ======================================
    // 1. VERIFY AMBULANCE OWNERSHIP
    // ======================================

    const [ambulances] = await db.execute(
      `
        SELECT
          id_ambulance,
          matricule,
          disponibilite,
          statut_connexion

        FROM ambulance

        WHERE
          id_hopital = ?
          AND id_ambulance = ?

        LIMIT 1
      `,
      [id_hopital, id_ambulance],
    );

    if (ambulances.length === 0) {
      return res.status(404).json({
        status: "error",
        message: "Ambulance introuvable pour cet hôpital.",
      });
    }

    const ambulance = ambulances[0];

    // ======================================
    // 2. GET MISSIONS OVERLAPPING THE PERIOD
    // ======================================

    const [missionRows] = await db.execute(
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

          m.description_mission

        FROM mission AS m

        WHERE
          m.id_hopital = ?
          AND m.id_ambulance = ?

          AND m.date_debut < DATE_ADD(?, INTERVAL 1 DAY)

          AND (
            m.date_fin IS NULL
            OR m.date_fin >= ?
          )

        ORDER BY
          m.date_debut DESC,
          m.id_mission DESC
      `,
      [id_hopital, id_ambulance, date_fin, date_debut],
    );

    // ======================================
    // 3. GET TRAFFIC-LIGHT PASSAGES
    // ONLY INSIDE THE SELECTED PERIOD
    // ======================================

    const [historyRows] = await db.execute(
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

          f.sens,
          f.latitude,
          f.longitude,

          c.nom_carrefour

        FROM historique AS h

        INNER JOIN mission AS m
          ON m.id_mission = h.id_mission

        INNER JOIN feu_tricolore AS f
          ON f.id_feu = h.id_feu

        LEFT JOIN carrefour AS c
          ON c.id_carrefour = f.id_carrefour

        WHERE
          m.id_hopital = ?
          AND m.id_ambulance = ?

          AND h.heure_passage >= ?

          AND h.heure_passage < DATE_ADD(?, INTERVAL 1 DAY)

        ORDER BY
          h.heure_passage ASC,
          h.id_historique ASC
      `,
      [id_hopital, id_ambulance, date_debut, date_fin],
    );

    // ======================================
    // 4. ASSOCIATE PASSAGES WITH MISSIONS
    // ======================================

    const passagesByMission = new Map();

    for (const passage of historyRows) {
      const missionKey = String(passage.id_mission);

      if (!passagesByMission.has(missionKey)) {
        passagesByMission.set(missionKey, []);
      }

      passagesByMission.get(missionKey).push({
        ...passage,

        latitude: toNullableNumber(passage.latitude),
        longitude: toNullableNumber(passage.longitude),
      });
    }

    // ======================================
    // 5. FORMAT MISSIONS
    // ======================================

    const missions = missionRows.map((mission) => ({
      ...mission,

      latitude_depart: toNullableNumber(mission.latitude_depart),
      longitude_depart: toNullableNumber(mission.longitude_depart),

      latitude_fin: toNullableNumber(mission.latitude_fin),
      longitude_fin: toNullableNumber(mission.longitude_fin),

      passages: passagesByMission.get(String(mission.id_mission)) || [],
    }));

    // ======================================
    // 6. RESPONSE
    // ======================================

    return res.status(200).json({
      status: "success",

      journal: {
        ambulance,

        periode: {
          date_debut,
          date_fin,
        },

        total_missions: missions.length,
        total_passages: historyRows.length,

        missions,
      },
    });
  } catch (error) {
    console.error("Get ambulance journal error:", error);

    return res.status(500).json({
      status: "error",
      message: "Impossible de générer le journal de l'ambulance.",
    });
  }
}
