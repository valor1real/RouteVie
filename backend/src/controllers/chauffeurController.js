import { db } from "../config/db.js";
import { getNextHospitalId } from "../utils/idGenerator.js";

// ==========================================
// AUTHENTICATED HOSPITAL
// ==========================================

function getHospitalId(req) {
  const auth = req.auth ?? req.user;
  const id = Number(auth?.id_hopital);

  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

// ==========================================
// VALIDATE CHAUFFEUR ID
// ==========================================

function getChauffeurId(req) {
  const id = Number(req.params.id);

  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

// ==========================================
// VALIDATE CHAUFFEUR INFORMATION
// ==========================================

function validateChauffeur(body) {
  const { nom, prenom, cin, telephone } = body ?? {};

  if (
    typeof nom !== "string" ||
    typeof prenom !== "string" ||
    typeof cin !== "string" ||
    typeof telephone !== "string"
  ) {
    return {
      error: "Veuillez renseigner toutes les informations du chauffeur.",
    };
  }

  const chauffeur = {
    nom: nom.trim(),
    prenom: prenom.trim(),
    cin: cin.trim().toUpperCase(),
    telephone: telephone.trim(),
  };

  if (
    !chauffeur.nom ||
    !chauffeur.prenom ||
    !chauffeur.cin ||
    !chauffeur.telephone
  ) {
    return {
      error: "Tous les champs obligatoires doivent être renseignés.",
    };
  }

  if (
    chauffeur.nom.length > 100 ||
    chauffeur.prenom.length > 100 ||
    chauffeur.cin.length > 20 ||
    chauffeur.telephone.length > 20
  ) {
    return {
      error: "Une ou plusieurs informations dépassent la longueur autorisée.",
    };
  }

  return { chauffeur };
}

// ==========================================
// GET ALL CHAUFFEURS
// ==========================================

export async function getChauffeurs(req, res) {
  try {
    const id_hopital = getHospitalId(req);

    if (!id_hopital) {
      return res.status(401).json({
        status: "error",
        message: "Session hospitalière invalide.",
      });
    }

    const [chauffeurs] = await db.execute(
      `SELECT
          id_chauffeur,
          nom,
          prenom,
          cin,
          telephone
       FROM chauffeur
       WHERE id_hopital = ?
       ORDER BY id_chauffeur DESC`,
      [id_hopital],
    );

    return res.status(200).json({
      status: "success",
      chauffeurs,
    });
  } catch (error) {
    console.error("Get chauffeurs error:", error);

    return res.status(500).json({
      status: "error",
      message: "Impossible de récupérer les chauffeurs.",
    });
  }
}

// ==========================================
// ADD CHAUFFEUR
// ==========================================

export async function addChauffeur(req, res) {
  // Get the authenticated hospital ID.
  const id_hopital = getHospitalId(req);

  if (!id_hopital) {
    return res.status(401).json({
      status: "error",
      message: "Session hospitalière invalide.",
    });
  }

  // Validate the submitted chauffeur information.
  const validation = validateChauffeur(req.body);

  if (validation.error) {
    return res.status(400).json({
      status: "error",
      message: validation.error,
    });
  }

  const { chauffeur } = validation;

  let connection;

  try {
    connection = await db.getConnection();

    await connection.beginTransaction();

    // Generate the next ID for this hospital.
    const id_chauffeur = await getNextHospitalId(
      connection,
      id_hopital,
      "CHAUFFEUR",
    );

    // Insert the chauffeur using the generated ID.
    await connection.execute(
      `INSERT INTO chauffeur (
          id_chauffeur,
          nom,
          prenom,
          cin,
          telephone,
          id_hopital
       )
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        id_chauffeur,
        chauffeur.nom,
        chauffeur.prenom,
        chauffeur.cin,
        chauffeur.telephone,
        id_hopital,
      ],
    );

    await connection.commit();

    return res.status(201).json({
      status: "success",
      message: "Chauffeur ajouté avec succès.",
      chauffeur: {
        id_chauffeur,
        ...chauffeur,
        id_hopital,
      },
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Chauffeur transaction rollback error:", rollbackError);
      }
    }

    console.error("Add chauffeur error:", error);

    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        status: "error",
        message: "Ce numéro de CIN est déjà utilisé.",
      });
    }

    return res.status(500).json({
      status: "error",
      message: "Impossible d'ajouter ce chauffeur.",
    });
  } finally {
    connection?.release();
  }
}

// ==========================================
// UPDATE CHAUFFEUR
// ==========================================

export async function updateChauffeur(req, res) {
  try {
    const id_hopital = getHospitalId(req);
    const id_chauffeur = getChauffeurId(req);

    if (!id_hopital) {
      return res.status(401).json({
        status: "error",
        message: "Session hospitalière invalide.",
      });
    }

    if (!id_chauffeur) {
      return res.status(400).json({
        status: "error",
        message: "Identifiant du chauffeur invalide.",
      });
    }

    const validation = validateChauffeur(req.body);

    if (validation.error) {
      return res.status(400).json({
        status: "error",
        message: validation.error,
      });
    }

    const { chauffeur } = validation;

    const [result] = await db.execute(
      `UPDATE chauffeur
       SET
          nom = ?,
          prenom = ?,
          cin = ?,
          telephone = ?
       WHERE
          id_chauffeur = ?
          AND id_hopital = ?`,
      [
        chauffeur.nom,
        chauffeur.prenom,
        chauffeur.cin,
        chauffeur.telephone,
        id_chauffeur,
        id_hopital,
      ],
    );

    if (result.affectedRows === 0) {
      const [existing] = await db.execute(
        `SELECT id_chauffeur
         FROM chauffeur
         WHERE id_chauffeur = ?
           AND id_hopital = ?
         LIMIT 1`,
        [id_chauffeur, id_hopital],
      );

      if (existing.length === 0) {
        return res.status(404).json({
          status: "error",
          message: "Ce chauffeur est introuvable.",
        });
      }
    }

    const [rows] = await db.execute(
      `SELECT
          id_chauffeur,
          nom,
          prenom,
          cin,
          telephone
       FROM chauffeur
       WHERE id_chauffeur = ?
         AND id_hopital = ?
       LIMIT 1`,
      [id_chauffeur, id_hopital],
    );

    return res.status(200).json({
      status: "success",
      message: "Chauffeur modifié avec succès.",
      chauffeur: rows[0],
    });
  } catch (error) {
    console.error("Update chauffeur error:", error);

    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        status: "error",
        message: "Ce numéro de CIN est déjà utilisé.",
      });
    }

    return res.status(500).json({
      status: "error",
      message: "Impossible de modifier ce chauffeur.",
    });
  }
}

// ==========================================
// DELETE CHAUFFEUR
// ==========================================

export async function deleteChauffeur(req, res) {
  try {
    const id_hopital = getHospitalId(req);
    const id_chauffeur = getChauffeurId(req);

    if (!id_hopital) {
      return res.status(401).json({
        status: "error",
        message: "Session hospitalière invalide.",
      });
    }

    if (!id_chauffeur) {
      return res.status(400).json({
        status: "error",
        message: "Identifiant du chauffeur invalide.",
      });
    }

    const [result] = await db.execute(
      `DELETE FROM chauffeur
       WHERE id_chauffeur = ?
         AND id_hopital = ?`,
      [id_chauffeur, id_hopital],
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        status: "error",
        message: "Ce chauffeur est introuvable.",
      });
    }

    return res.status(200).json({
      status: "success",
      message: "Chauffeur supprimé avec succès.",
    });
  } catch (error) {
    console.error("Delete chauffeur error:", error);

    if (error.code === "ER_ROW_IS_REFERENCED_2" || error.errno === 1451) {
      return res.status(409).json({
        status: "error",
        message:
          "Impossible de supprimer ce chauffeur : il est associé à d'autres données.",
      });
    }

    return res.status(500).json({
      status: "error",
      message: "Impossible de supprimer ce chauffeur.",
    });
  }
}
