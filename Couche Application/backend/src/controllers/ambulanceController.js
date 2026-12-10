import { db } from "../config/db.js";
import { getNextHospitalId } from "../utils/idGenerator.js";

// ==========================================
// ALLOWED AVAILABILITY VALUES
// ==========================================

const ALLOWED_AVAILABILITY = ["DISPONIBLE", "NON_DISPONIBLE"];

// ==========================================
// AUTHENTICATED HOSPITAL
// ==========================================

function getHospitalId(req) {
  const auth = req.auth ?? req.user;
  const id = Number(auth?.id_hopital);

  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

// ==========================================
// VALIDATE AMBULANCE ID
// ==========================================

function getAmbulanceId(req) {
  const id = Number(req.params.id);

  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

// ==========================================
// NORMALIZE MATRICULE
// ==========================================

function normalizeMatricule(value) {
  if (typeof value !== "string") {
    return null;
  }

  const matricule = value.trim().toUpperCase();

  if (!matricule || matricule.length > 50) {
    return null;
  }

  return matricule;
}

// ==========================================
// GET HOSPITAL AMBULANCES
// ==========================================

export async function getAmbulances(req, res) {
  try {
    const id_hopital = getHospitalId(req);

    if (!id_hopital) {
      return res.status(401).json({
        status: "error",
        message: "Session hospitalière invalide.",
      });
    }

    const [rows] = await db.execute(
      `SELECT
          id_ambulance,
          matricule,
          disponibilite,
          statut_connexion
       FROM ambulance
       WHERE id_hopital = ?
       ORDER BY id_ambulance DESC`,
      [id_hopital],
    );

    return res.status(200).json({
      status: "success",
      ambulances: rows,
    });
  } catch (error) {
    console.error("Get ambulances error:", error);

    return res.status(500).json({
      status: "error",
      message: "Unable to retrieve ambulances.",
    });
  }
}

// ==========================================
// ADD AMBULANCE
// ==========================================

export async function addAmbulance(req, res) {
  const id_hopital = getHospitalId(req);

  if (!id_hopital) {
    return res.status(401).json({
      status: "error",
      message: "Session hospitalière invalide.",
    });
  }

  const matricule = normalizeMatricule(req.body?.matricule);

  // Use the database default when availability is not supplied.
  const disponibilite = req.body?.disponibilite ?? "DISPONIBLE";

  if (!matricule || !ALLOWED_AVAILABILITY.includes(disponibilite)) {
    return res.status(400).json({
      status: "error",
      message: "Un matricule et une disponibilité valides sont requis.",
    });
  }

  let connection;

  try {
    connection = await db.getConnection();

    await connection.beginTransaction();

    // Generate the next ID for this hospital.
    const id_ambulance = await getNextHospitalId(
      connection,
      id_hopital,
      "AMBULANCE",
    );

    // Insert the ambulance using the generated ID.
    await connection.execute(
      `INSERT INTO ambulance (
          id_ambulance,
          matricule,
          disponibilite,
          id_hopital
       )
       VALUES (?, ?, ?, ?)`,
      [id_ambulance, matricule, disponibilite, id_hopital],
    );

    await connection.commit();

    return res.status(201).json({
      status: "success",
      message: "Ambulance ajoutée avec succès.",
      ambulance: {
        id_ambulance,
        matricule,
        disponibilite,
        statut_connexion: "HORS_LIGNE",
        id_hopital,
      },
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Ambulance transaction rollback error:", rollbackError);
      }
    }

    console.error("Add ambulance error:", error);

    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        status: "error",
        message: "This ambulance matricule is already registered.",
      });
    }

    return res.status(500).json({
      status: "error",
      message: "Unable to add ambulance.",
    });
  } finally {
    connection?.release();
  }
}

// ==========================================
// UPDATE AMBULANCE
// ==========================================

export async function updateAmbulance(req, res) {
  try {
    const id_hopital = getHospitalId(req);
    const id = getAmbulanceId(req);

    if (!id_hopital) {
      return res.status(401).json({
        status: "error",
        message: "Invalid hospital session.",
      });
    }

    if (!id) {
      return res.status(400).json({
        status: "error",
        message: "Invalid ambulance ID.",
      });
    }

    const matricule = normalizeMatricule(req.body?.matricule);
    const disponibilite = req.body?.disponibilite;

    if (!matricule || !ALLOWED_AVAILABILITY.includes(disponibilite)) {
      return res.status(400).json({
        status: "error",
        message: "Valid matricule and availability are required.",
      });
    }

    // Verify that the ambulance belongs to this hospital.

    const [existingRows] = await db.execute(
      `SELECT id_ambulance
       FROM ambulance
       WHERE
          id_ambulance = ?
          AND id_hopital = ?
       LIMIT 1`,
      [id, id_hopital],
    );

    if (existingRows.length === 0) {
      return res.status(404).json({
        status: "error",
        message: "Ambulance not found.",
      });
    }

    await db.execute(
      `UPDATE ambulance
       SET
          matricule = ?,
          disponibilite = ?
       WHERE
          id_ambulance = ?
          AND id_hopital = ?`,
      [matricule, disponibilite, id, id_hopital],
    );

    const [updatedRows] = await db.execute(
      `SELECT
          id_ambulance,
          matricule,
          disponibilite,
          statut_connexion
       FROM ambulance
       WHERE
          id_ambulance = ?
          AND id_hopital = ?`,
      [id, id_hopital],
    );

    return res.status(200).json({
      status: "success",
      message: "Ambulance updated successfully.",
      ambulance: updatedRows[0],
    });
  } catch (error) {
    console.error("Update ambulance error:", error);

    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        status: "error",
        message: "This ambulance matricule is already registered.",
      });
    }

    return res.status(500).json({
      status: "error",
      message: "Unable to update ambulance.",
    });
  }
}

// ==========================================
// DELETE AMBULANCE
// ==========================================

export async function deleteAmbulance(req, res) {
  try {
    const id_hopital = getHospitalId(req);
    const id = getAmbulanceId(req);

    if (!id_hopital) {
      return res.status(401).json({
        status: "error",
        message: "Invalid hospital session.",
      });
    }

    if (!id) {
      return res.status(400).json({
        status: "error",
        message: "Invalid ambulance ID.",
      });
    }

    const [result] = await db.execute(
      `DELETE FROM ambulance
       WHERE
          id_ambulance = ?
          AND id_hopital = ?`,
      [id, id_hopital],
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        status: "error",
        message: "Ambulance not found.",
      });
    }

    return res.status(200).json({
      status: "success",
      message: "Ambulance deleted successfully.",
    });
  } catch (error) {
    console.error("Delete ambulance error:", error);

    if (error.code === "ER_ROW_IS_REFERENCED_2" || error.errno === 1451) {
      return res.status(409).json({
        status: "error",
        message:
          "Impossible de supprimer cette ambulance : elle est associée à une ou plusieurs missions. Si elle ne fait plus partie de votre flotte, vous pouvez la passer en non disponible.",
      });
    }

    return res.status(500).json({
      status: "error",
      message: "Impossible de supprimer cette ambulance.",
    });
  }
}
