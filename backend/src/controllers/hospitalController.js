import bcrypt from "bcryptjs";
import { Buffer } from "node:buffer";

import { db } from "../config/db.js";

// ==========================================
// AUTHENTICATED HOSPITAL
// ==========================================

function getHospitalId(req) {
  const id = Number(req.auth?.id_hopital);

  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

// ==========================================
// GET HOSPITAL PROFILE
// ==========================================

export async function getHospitalProfile(req, res) {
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
          id_hopital,
          nom_hopital,
          adresse,
          ville,
          email_compte

       FROM hopital

       WHERE id_hopital = ?

       LIMIT 1`,
      [id_hopital],
    );

    if (rows.length === 0) {
      return res.status(404).json({
        status: "error",
        message: "Hôpital introuvable.",
      });
    }

    return res.status(200).json({
      status: "success",
      hospital: rows[0],
    });
  } catch (error) {
    console.error("Get hospital profile error:", error);

    return res.status(500).json({
      status: "error",
      message: "Impossible de récupérer les informations de l'hôpital.",
    });
  }
}

// ==========================================
// UPDATE HOSPITAL PROFILE
// ==========================================

export async function updateHospitalProfile(req, res) {
  try {
    const id_hopital = getHospitalId(req);

    if (!id_hopital) {
      return res.status(401).json({
        status: "error",
        message: "Session hospitalière invalide.",
      });
    }

    const { nom_hopital, adresse, ville, email_compte } = req.body ?? {};

    if (
      typeof nom_hopital !== "string" ||
      typeof adresse !== "string" ||
      typeof ville !== "string" ||
      typeof email_compte !== "string"
    ) {
      return res.status(400).json({
        status: "error",
        message: "Veuillez renseigner des informations valides.",
      });
    }

    const hospital = {
      nom_hopital: nom_hopital.trim(),
      adresse: adresse.trim(),
      ville: ville.trim(),
      email_compte: email_compte.trim().toLowerCase(),
    };

    if (
      !hospital.nom_hopital ||
      !hospital.adresse ||
      !hospital.ville ||
      !hospital.email_compte
    ) {
      return res.status(400).json({
        status: "error",
        message: "Le nom, l'adresse, la ville et l'e-mail sont obligatoires.",
      });
    }

    if (
      hospital.nom_hopital.length > 150 ||
      hospital.adresse.length > 255 ||
      hospital.ville.length > 100 ||
      hospital.email_compte.length > 254
    ) {
      return res.status(400).json({
        status: "error",
        message:
          "Une ou plusieurs informations dépassent la longueur autorisée.",
      });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(hospital.email_compte)) {
      return res.status(400).json({
        status: "error",
        message: "Adresse e-mail invalide.",
      });
    }

    await db.execute(
      `UPDATE hopital

       SET
          nom_hopital = ?,
          adresse = ?,
          ville = ?,
          email_compte = ?

       WHERE id_hopital = ?`,
      [
        hospital.nom_hopital,
        hospital.adresse,
        hospital.ville,
        hospital.email_compte,
        id_hopital,
      ],
    );

    const [rows] = await db.execute(
      `SELECT
          id_hopital,
          nom_hopital,
          adresse,
          ville,
          email_compte

       FROM hopital

       WHERE id_hopital = ?

       LIMIT 1`,
      [id_hopital],
    );

    return res.status(200).json({
      status: "success",
      message: "Informations de l'hôpital mises à jour avec succès.",
      hospital: rows[0],
    });
  } catch (error) {
    console.error("Update hospital profile error:", error);

    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        status: "error",
        message: "Cette adresse e-mail est déjà utilisée par un autre hôpital.",
      });
    }

    return res.status(500).json({
      status: "error",
      message: "Impossible de mettre à jour les informations de l'hôpital.",
    });
  }
}

// ==========================================
// CHANGE HOSPITAL PASSWORD
// ==========================================

export async function changeHospitalPassword(req, res) {
  try {
    const id_hopital = getHospitalId(req);

    if (!id_hopital) {
      return res.status(401).json({
        status: "error",
        message: "Session hospitalière invalide.",
      });
    }

    const { currentPassword, newPassword } = req.body ?? {};

    if (
      typeof currentPassword !== "string" ||
      typeof newPassword !== "string" ||
      !currentPassword ||
      !newPassword
    ) {
      return res.status(400).json({
        status: "error",
        message: "Veuillez renseigner le mot de passe actuel et le nouveau.",
      });
    }

    if (newPassword.length < 8) {
      return res.status(400).json({
        status: "error",
        message: "Le nouveau mot de passe doit contenir au moins 8 caractères.",
      });
    }

    if (Buffer.byteLength(newPassword, "utf8") > 72) {
      return res.status(400).json({
        status: "error",
        message: "Le nouveau mot de passe ne doit pas dépasser 72 octets.",
      });
    }

    const [rows] = await db.execute(
      `SELECT password_hash
       FROM hopital
       WHERE id_hopital = ?
       LIMIT 1`,
      [id_hopital],
    );

    if (rows.length === 0) {
      return res.status(404).json({
        status: "error",
        message: "Hôpital introuvable.",
      });
    }

    const passwordValid = await bcrypt.compare(
      currentPassword,
      rows[0].password_hash,
    );

    if (!passwordValid) {
      return res.status(401).json({
        status: "error",
        message: "Le mot de passe actuel est incorrect.",
      });
    }

    const password_hash = await bcrypt.hash(newPassword, 12);

    await db.execute(
      `UPDATE hopital
       SET password_hash = ?
       WHERE id_hopital = ?`,
      [password_hash, id_hopital],
    );

    return res.status(200).json({
      status: "success",
      message: "Mot de passe modifié avec succès.",
    });
  } catch (error) {
    console.error("Change hospital password error:", error);

    return res.status(500).json({
      status: "error",
      message: "Impossible de modifier le mot de passe.",
    });
  }
}
