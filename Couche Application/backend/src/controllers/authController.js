import process from "node:process";

import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { emitToHospital } from "../config/socket.js";

import { db } from "../config/db.js";

// ==========================================
// GENERATE TOKEN
// ==========================================

function generateToken(payload) {
  return jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: "8h",
  });
}

// ==========================================
// REGISTER HOSPITAL
// ==========================================

export async function registerHospital(req, res) {
  try {
    const { nom_hopital, adresse, ville, email_compte, password } = req.body;

    if (
      typeof nom_hopital !== "string" ||
      typeof adresse !== "string" ||
      typeof ville !== "string" ||
      typeof email_compte !== "string" ||
      typeof password !== "string" ||
      !nom_hopital.trim() ||
      !adresse.trim() ||
      !ville.trim() ||
      !email_compte.trim() ||
      !password
    ) {
      return res.status(400).json({
        status: "error",
        message: "All fields are required.",
      });
    }

    const email = email_compte.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(email)) {
      return res.status(400).json({
        status: "error",
        message: "Invalid email address.",
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        status: "error",
        message: "Password must contain at least 8 characters.",
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const [insertResult] = await db.execute(
      `INSERT INTO hopital (
                nom_hopital,
                adresse,
                ville,
                email_compte,
                password_hash
            )
            VALUES (?, ?, ?, ?, ?)`,
      [nom_hopital.trim(), adresse.trim(), ville.trim(), email, passwordHash],
    );

    const hospital = {
      id_hopital: insertResult.insertId,
      nom_hopital: nom_hopital.trim(),
      email_compte: email,
    };

    const token = generateToken({
      id_hopital: hospital.id_hopital,
      role: "hospital",
    });

    return res.status(201).json({
      status: "success",
      message: "Hospital registered successfully.",
      token,
      hospital,
    });
  } catch (error) {
    console.error("Hospital registration error:", error);

    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        status: "error",
        message: "This hospital email is already registered.",
      });
    }

    return res.status(500).json({
      status: "error",
      message: "Unable to register hospital.",
    });
  }
}

// ==========================================
// HOSPITAL LOGIN
// ==========================================

export async function loginHospital(req, res) {
  try {
    const { email_compte, password } = req.body;

    if (
      typeof email_compte !== "string" ||
      typeof password !== "string" ||
      !email_compte.trim() ||
      !password
    ) {
      return res.status(400).json({
        status: "error",
        message: "Email and password are required.",
      });
    }

    const email = email_compte.trim().toLowerCase();

    const [rows] = await db.execute(
      `SELECT
                id_hopital,
                nom_hopital,
                email_compte,
                password_hash
            FROM hopital
            WHERE email_compte = ?
            LIMIT 1`,
      [email],
    );

    if (rows.length === 0) {
      return res.status(401).json({
        status: "error",
        message: "Invalid email or password.",
      });
    }

    const hospital = rows[0];

    const passwordValid = await bcrypt.compare(
      password,
      hospital.password_hash,
    );

    if (!passwordValid) {
      return res.status(401).json({
        status: "error",
        message: "Invalid email or password.",
      });
    }

    const token = generateToken({
      id_hopital: hospital.id_hopital,
      role: "hospital",
    });

    return res.status(200).json({
      status: "success",
      message: "Hospital login successful.",
      token,
      hospital: {
        id_hopital: hospital.id_hopital,
        nom_hopital: hospital.nom_hopital,
        email_compte: hospital.email_compte,
      },
    });
  } catch (error) {
    console.error("Hospital login error:", error);

    return res.status(500).json({
      status: "error",
      message: "Unable to process hospital login.",
    });
  }
}

// ==========================================
// SIMULATED AMBULANCE IDENTIFICATION
// POST /api/auth/ambulance/connect
// ==========================================

export async function connectAmbulanceDevice(req, res) {
  const id_hopital = Number(req.body?.id_hopital);
  const id_ambulance = Number(req.body?.id_ambulance);
  const id_chauffeur = Number(req.body?.id_chauffeur);

  if (
    !Number.isSafeInteger(id_hopital) ||
    id_hopital <= 0 ||
    !Number.isSafeInteger(id_ambulance) ||
    id_ambulance <= 0 ||
    !Number.isSafeInteger(id_chauffeur) ||
    id_chauffeur <= 0
  ) {
    return res.status(400).json({
      status: "error",
      message: "Les identifiants transmis sont invalides.",
    });
  }

  try {
    // Verify the hospital, ambulance and chauffeur together.

    const [rows] = await db.execute(
      `SELECT
          a.id_hopital,
          a.id_ambulance,
          a.matricule,
          a.disponibilite,
          a.statut_connexion,

          h.nom_hopital,

          c.id_chauffeur,
          c.nom,
          c.prenom,
          c.cin,
          c.telephone

       FROM ambulance AS a

       INNER JOIN hopital AS h
          ON h.id_hopital = a.id_hopital

       INNER JOIN chauffeur AS c
          ON c.id_hopital = a.id_hopital
          AND c.id_chauffeur = ?

       WHERE
          a.id_hopital = ?
          AND a.id_ambulance = ?

       LIMIT 1`,
      [id_chauffeur, id_hopital, id_ambulance],
    );

    if (rows.length === 0) {
      return res.status(401).json({
        status: "error",
        message: "Identification de l'ambulance ou du chauffeur invalide.",
      });
    }

    const data = rows[0];

    if (data.disponibilite !== "DISPONIBLE") {
      return res.status(403).json({
        status: "error",
        message: "Cette ambulance est actuellement indisponible.",
      });
    }

    if (data.statut_connexion === "EN_LIGNE") {
      return res.status(409).json({
        status: "error",
        message: "Cette ambulance possède déjà une session active.",
      });
    }

    // Activate the ambulance only if it is still offline.

    const [updateResult] = await db.execute(
      `UPDATE ambulance
       SET statut_connexion = 'EN_LIGNE'
       WHERE
          id_hopital = ?
          AND id_ambulance = ?
          AND disponibilite = 'DISPONIBLE'
          AND statut_connexion = 'HORS_LIGNE'`,
      [id_hopital, id_ambulance],
    );

    if (updateResult.affectedRows === 0) {
      return res.status(409).json({
        status: "error",
        message: "Impossible d'activer cette session ambulance.",
      });
    }

    emitToHospital(id_hopital, "ambulance:status", {
      id_hopital,
      id_ambulance,
      statut_connexion: "EN_LIGNE",
    });

    const token = generateToken({
      id_hopital,
      id_ambulance,
      id_chauffeur,
      role: "driver",
    });

    return res.status(200).json({
      status: "success",
      message: "Identification réussie.",
      token,

      driver: {
        id_chauffeur: data.id_chauffeur,
        nom: data.nom,
        prenom: data.prenom,
        cin: data.cin,
        telephone: data.telephone,
      },

      ambulance: {
        id_hopital: data.id_hopital,
        id_ambulance: data.id_ambulance,
        matricule: data.matricule,
        disponibilite: data.disponibilite,
        statut_connexion: "EN_LIGNE",
      },

      hospital: {
        id_hopital: data.id_hopital,
        nom_hopital: data.nom_hopital,
      },
    });
  } catch (error) {
    console.error("Ambulance identification error:", error);

    return res.status(500).json({
      status: "error",
      message: "Impossible d'identifier cette ambulance.",
    });
  }
}

// ==========================================
// DRIVER LOGOUT
// ==========================================

export async function logoutDriver(req, res) {
  try {
    const auth = req.auth ?? req.user;

    const id_ambulance = Number(auth?.id_ambulance);
    const id_hopital = Number(auth?.id_hopital);

    if (
      !Number.isSafeInteger(id_ambulance) ||
      id_ambulance <= 0 ||
      !Number.isSafeInteger(id_hopital) ||
      id_hopital <= 0
    ) {
      return res.status(401).json({
        status: "error",
        message: "Session chauffeur invalide.",
      });
    }

    const [result] = await db.execute(
      `UPDATE ambulance

       SET statut_connexion = 'HORS_LIGNE'

       WHERE
          id_ambulance = ?
          AND id_hopital = ?`,
      [id_ambulance, id_hopital],
    );

    // Notify the hospital interface immediately.
    if (result.affectedRows > 0) {
      emitToHospital(id_hopital, "ambulance:status", {
        id_ambulance,
        statut_connexion: "HORS_LIGNE",
      });
    }

    if (result.affectedRows === 0) {
      const [rows] = await db.execute(
        `SELECT id_ambulance

         FROM ambulance

         WHERE
            id_ambulance = ?
            AND id_hopital = ?

         LIMIT 1`,
        [id_ambulance, id_hopital],
      );

      if (rows.length === 0) {
        return res.status(404).json({
          status: "error",
          message: "Ambulance introuvable.",
        });
      }

      // Notify the hospital that the ambulance is offline.
      emitToHospital(id_hopital, "ambulance:status", {
        id_ambulance,
        statut_connexion: "HORS_LIGNE",
      });
    }

    return res.status(200).json({
      status: "success",
      message: "Déconnexion enregistrée avec succès.",
    });
  } catch (error) {
    console.error("Driver logout error:", error);

    return res.status(500).json({
      status: "error",
      message: "Impossible d'enregistrer la déconnexion.",
    });
  }
}
