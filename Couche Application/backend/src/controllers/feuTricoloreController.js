import { db } from "../config/db.js";

// ==========================================
// DETECTION ZONE FIELDS
// ==========================================

const ZONE_300_FIELDS = [
  "latmin_zone_300m",
  "latmax_zone_300m",
  "longmin_zone_300m",
  "longmax_zone_300m",
];

const ZONE_700_FIELDS = [
  "latmin_zone_700m",
  "latmax_zone_700m",
  "longmin_zone_700m",
  "longmax_zone_700m",
];

const ALL_ZONE_FIELDS = [...ZONE_300_FIELDS, ...ZONE_700_FIELDS];

// ==========================================
// CHECK DUPLICATE TRAFFIC LIGHT COORDINATES
// ==========================================

async function findDuplicateCoordinates(
  latitude,
  longitude,
  excludedId = null,
) {
  let sql = `
    SELECT id_feu
    FROM feu_tricolore
    WHERE latitude = CAST(? AS DECIMAL(10,7))
      AND longitude = CAST(? AS DECIMAL(10,7))
  `;

  const params = [latitude, longitude];

  if (excludedId !== null) {
    sql += " AND id_feu <> ?";
    params.push(excludedId);
  }

  sql += " LIMIT 1";

  const [rows] = await db.execute(sql, params);

  return rows[0] || null;
}

function duplicateCoordinatesMessage(idFeu = null) {
  if (idFeu !== null) {
    return `Ces coordonnées sont déjà utilisées par le feu ${String(idFeu).padStart(2, "0")}.`;
  }

  return "Ces coordonnées sont déjà utilisées par un autre feu tricolore.";
}

// ==========================================
// FORMAT DATABASE RESULT
// ==========================================

function numberOrNull(value) {
  return value === null || value === undefined ? null : Number(value);
}

function formatFeu(row) {
  if (!row) return null;

  return {
    id_feu: Number(row.id_feu),

    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    sens: row.sens,

    latmin_zone_300m: numberOrNull(row.latmin_zone_300m),
    latmax_zone_300m: numberOrNull(row.latmax_zone_300m),
    longmin_zone_300m: numberOrNull(row.longmin_zone_300m),
    longmax_zone_300m: numberOrNull(row.longmax_zone_300m),

    latmin_zone_700m: numberOrNull(row.latmin_zone_700m),
    latmax_zone_700m: numberOrNull(row.latmax_zone_700m),
    longmin_zone_700m: numberOrNull(row.longmin_zone_700m),
    longmax_zone_700m: numberOrNull(row.longmax_zone_700m),

    temps_feu: Number(row.temps_feu),
    id_carrefour: numberOrNull(row.id_carrefour),
    nom_carrefour: row.nom_carrefour ?? null,
  };
}

// ==========================================
// VALIDATE TRAFFIC LIGHT DATA
// ==========================================

function validateFeuData(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return {
      valid: false,
      message: "Données invalides.",
    };
  }

  const allowedDirections = ["NORD", "SUD", "EST", "OUEST"];

  const sens =
    typeof body.sens === "string" ? body.sens.trim().toUpperCase() : "";

  if (!allowedDirections.includes(sens)) {
    return {
      valid: false,
      message: "Le sens doit être NORD, SUD, EST ou OUEST.",
    };
  }

  function readNumber(field, min, max, optional = false) {
    const raw = body[field];

    if (
      optional &&
      (raw === undefined || raw === null || String(raw).trim() === "")
    ) {
      return {
        valid: true,
        value: null,
      };
    }

    if (raw === undefined || raw === null || String(raw).trim() === "") {
      return {
        valid: false,
        message: `Le champ ${field} est obligatoire.`,
      };
    }

    const value = Number(raw);

    if (!Number.isFinite(value) || value < min || value > max) {
      return {
        valid: false,
        message: `La valeur de ${field} est invalide.`,
      };
    }

    return {
      valid: true,
      value,
    };
  }

  // Main traffic-light coordinates.

  const latitude = readNumber("latitude", -90, 90);
  const longitude = readNumber("longitude", -180, 180);

  if (!latitude.valid) {
    return { valid: false, message: latitude.message };
  }

  if (!longitude.valid) {
    return { valid: false, message: longitude.message };
  }

  const data = {
    sens,
    latitude: latitude.value,
    longitude: longitude.value,
  };

  // Read the eight detection-zone boundaries.

  for (const field of ALL_ZONE_FIELDS) {
    const isLatitude = field.startsWith("lat");

    const result = readNumber(
      field,
      isLatitude ? -90 : -180,
      isLatitude ? 90 : 180,
      true,
    );

    if (!result.valid) {
      return {
        valid: false,
        message: result.message,
      };
    }

    data[field] = result.value;
  }

  // Each zone must be completely empty or completely filled.

  function validateZone(fields, label) {
    const filledCount = fields.filter((field) => data[field] !== null).length;

    if (filledCount === 0) return null;

    if (filledCount !== 4) {
      return `Veuillez remplir les quatre coordonnées de la zone ${label}, ou les laisser toutes vides.`;
    }

    const [latmin, latmax, longmin, longmax] = fields.map(
      (field) => data[field],
    );

    if (latmin > latmax) {
      return `La latitude minimale de la zone ${label} doit être inférieure ou égale à la latitude maximale.`;
    }

    if (longmin > longmax) {
      return `La longitude minimale de la zone ${label} doit être inférieure ou égale à la longitude maximale.`;
    }

    return null;
  }

  const zone300Error = validateZone(ZONE_300_FIELDS, "300 m");

  if (zone300Error) {
    return {
      valid: false,
      message: zone300Error,
    };
  }

  const zone700Error = validateZone(ZONE_700_FIELDS, "700 m");

  if (zone700Error) {
    return {
      valid: false,
      message: zone700Error,
    };
  }

  // Traffic-light duration.

  const temps_feu = Number(body.temps_feu);

  if (
    body.temps_feu === undefined ||
    body.temps_feu === null ||
    String(body.temps_feu).trim() === "" ||
    !Number.isSafeInteger(temps_feu) ||
    temps_feu <= 0 ||
    temps_feu > 4294967295
  ) {
    return {
      valid: false,
      message: "La durée du feu doit être un entier positif.",
    };
  }

  data.temps_feu = temps_feu;

  return {
    valid: true,
    data,
  };
}

// ==========================================
// SELECT ONE TRAFFIC LIGHT
// ==========================================

async function selectFeu(id_feu) {
  const [rows] = await db.execute(
    `
      SELECT
        f.id_feu,
        f.latitude,
        f.longitude,
        f.sens,

        f.latmin_zone_300m,
        f.latmax_zone_300m,
        f.longmin_zone_300m,
        f.longmax_zone_300m,

        f.latmin_zone_700m,
        f.latmax_zone_700m,
        f.longmin_zone_700m,
        f.longmax_zone_700m,

        f.temps_feu,
        f.id_carrefour,

        c.nom_carrefour

      FROM feu_tricolore AS f

      LEFT JOIN carrefour AS c
        ON c.id_carrefour = f.id_carrefour

      WHERE f.id_feu = ?

      LIMIT 1
    `,
    [id_feu],
  );

  return formatFeu(rows[0]);
}

// ==========================================
// GET ALL TRAFFIC LIGHTS
// GET /api/feux-tricolores
// ==========================================

export async function getFeuxTricolores(req, res) {
  try {
    const [rows] = await db.execute(`
      SELECT
        f.id_feu,
        f.latitude,
        f.longitude,
        f.sens,

        f.latmin_zone_300m,
        f.latmax_zone_300m,
        f.longmin_zone_300m,
        f.longmax_zone_300m,

        f.latmin_zone_700m,
        f.latmax_zone_700m,
        f.longmin_zone_700m,
        f.longmax_zone_700m,

        f.temps_feu,
        f.id_carrefour,

        c.nom_carrefour

      FROM feu_tricolore AS f

      LEFT JOIN carrefour AS c
        ON c.id_carrefour = f.id_carrefour

      ORDER BY f.id_feu DESC
    `);

    const feux = rows.map(formatFeu);

    return res.status(200).json({
      status: "success",
      count: feux.length,
      feux,
    });
  } catch (error) {
    console.error("Get traffic lights error:", error);

    return res.status(500).json({
      status: "error",
      message: "Impossible de récupérer les feux tricolores.",
    });
  }
}

// ==========================================
// GET ONE TRAFFIC LIGHT
// GET /api/feux-tricolores/:id
// ==========================================

export async function getFeuTricoloreById(req, res) {
  const id = Number(req.params.id);

  if (!Number.isSafeInteger(id) || id <= 0) {
    return res.status(400).json({
      status: "error",
      message: "Identifiant du feu tricolore invalide.",
    });
  }

  try {
    const feu = await selectFeu(id);

    if (!feu) {
      return res.status(404).json({
        status: "error",
        message: "Feu tricolore introuvable.",
      });
    }

    return res.status(200).json({
      status: "success",
      feu,
    });
  } catch (error) {
    console.error("Get traffic light by ID error:", error);

    return res.status(500).json({
      status: "error",
      message: "Impossible de récupérer ce feu tricolore.",
    });
  }
}

// ==========================================
// CREATE TRAFFIC LIGHT
// POST /api/feux-tricolores
// ==========================================

export async function createFeuTricolore(req, res) {
  const validation = validateFeuData(req.body);

  if (!validation.valid) {
    return res.status(400).json({
      status: "error",
      message: validation.message,
    });
  }

  try {
    const data = validation.data;

    const duplicateFeu = await findDuplicateCoordinates(
      data.latitude,
      data.longitude,
    );

    if (duplicateFeu) {
      return res.status(409).json({
        status: "error",
        message: duplicateCoordinatesMessage(duplicateFeu.id_feu),
      });
    }

    const columns = [
      "latitude",
      "longitude",
      "sens",

      ...ZONE_300_FIELDS,
      ...ZONE_700_FIELDS,

      "temps_feu",
    ];

    const values = columns.map((column) => data[column]);
    const placeholders = columns.map(() => "?").join(", ");

    const [result] = await db.execute(
      `
        INSERT INTO feu_tricolore (
          ${columns.join(", ")}
        )
        VALUES (${placeholders})
      `,
      values,
    );

    const feu = await selectFeu(result.insertId);

    return res.status(201).json({
      status: "success",
      message: "Feu tricolore créé avec succès.",
      feu,
    });
  } catch (error) {
    console.error("Create traffic light error:", error);

    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        status: "error",
        message: duplicateCoordinatesMessage(),
      });
    }

    return res.status(500).json({
      status: "error",
      message: "Impossible de créer le feu tricolore.",
    });
  }
}

// ==========================================
// UPDATE TRAFFIC LIGHT
// PUT /api/feux-tricolores/:id
// ==========================================

export async function updateFeuTricolore(req, res) {
  const id = Number(req.params.id);

  if (!Number.isSafeInteger(id) || id <= 0) {
    return res.status(400).json({
      status: "error",
      message: "Identifiant du feu tricolore invalide.",
    });
  }

  const validation = validateFeuData(req.body);

  if (!validation.valid) {
    return res.status(400).json({
      status: "error",
      message: validation.message,
    });
  }

  try {
    const [existingRows] = await db.execute(
      `
        SELECT id_feu
        FROM feu_tricolore
        WHERE id_feu = ?
        LIMIT 1
      `,
      [id],
    );

    if (existingRows.length === 0) {
      return res.status(404).json({
        status: "error",
        message: "Feu tricolore introuvable.",
      });
    }

    const data = validation.data;

    const duplicateFeu = await findDuplicateCoordinates(
      data.latitude,
      data.longitude,
      id,
    );

    if (duplicateFeu) {
      return res.status(409).json({
        status: "error",
        message: duplicateCoordinatesMessage(duplicateFeu.id_feu),
      });
    }

    const columns = [
      "latitude",
      "longitude",
      "sens",

      ...ZONE_300_FIELDS,
      ...ZONE_700_FIELDS,

      "temps_feu",
    ];

    const assignments = columns.map((column) => `${column} = ?`).join(", ");

    await db.execute(
      `
        UPDATE feu_tricolore
        SET ${assignments}
        WHERE id_feu = ?
      `,
      [...columns.map((column) => data[column]), id],
    );

    const feu = await selectFeu(id);

    return res.status(200).json({
      status: "success",
      message: "Feu tricolore modifié avec succès.",
      feu,
    });
  } catch (error) {
    console.error("Update traffic light error:", error);

    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        status: "error",
        message: duplicateCoordinatesMessage(),
      });
    }

    return res.status(500).json({
      status: "error",
      message: "Impossible de modifier le feu tricolore.",
    });
  }
}

// ==========================================
// UPDATE TRAFFIC LIGHT ASSIGNMENT
// PATCH /api/feux-tricolores/:id/assignment
// ==========================================

export async function updateFeuAssignment(req, res) {
  const id_feu = Number(req.params.id);
  const rawIdCarrefour = req.body?.id_carrefour;

  if (!Number.isSafeInteger(id_feu) || id_feu <= 0) {
    return res.status(400).json({
      status: "error",
      message: "Identifiant du feu tricolore invalide.",
    });
  }

  if (rawIdCarrefour === undefined) {
    return res.status(400).json({
      status: "error",
      message: "L'identifiant du carrefour est obligatoire.",
    });
  }

  let id_carrefour = null;

  if (rawIdCarrefour !== null) {
    id_carrefour = Number(rawIdCarrefour);

    if (
      !Number.isSafeInteger(id_carrefour) ||
      id_carrefour <= 0 ||
      id_carrefour > 4294967295
    ) {
      return res.status(400).json({
        status: "error",
        message: "Identifiant du carrefour invalide.",
      });
    }
  }

  try {
    const existingFeu = await selectFeu(id_feu);

    if (!existingFeu) {
      return res.status(404).json({
        status: "error",
        message: "Feu tricolore introuvable.",
      });
    }

    if (id_carrefour !== null) {
      const [carrefourRows] = await db.execute(
        `
          SELECT id_carrefour
          FROM carrefour
          WHERE id_carrefour = ?
          LIMIT 1
        `,
        [id_carrefour],
      );

      if (carrefourRows.length === 0) {
        return res.status(404).json({
          status: "error",
          message: "Carrefour introuvable.",
        });
      }
    }

    await db.execute(
      `
        UPDATE feu_tricolore
        SET id_carrefour = ?
        WHERE id_feu = ?
      `,
      [id_carrefour, id_feu],
    );

    const feu = await selectFeu(id_feu);

    return res.status(200).json({
      status: "success",
      message: "Affectation mise à jour avec succès.",
      feu,
    });
  } catch (error) {
    console.error("Update traffic light assignment error:", error);

    return res.status(500).json({
      status: "error",
      message: "Impossible de modifier l'affectation du feu.",
    });
  }
}

// ==========================================
// DELETE TRAFFIC LIGHT
// DELETE /api/feux-tricolores/:id
// ==========================================

export async function deleteFeuTricolore(req, res) {
  const id = Number(req.params.id);

  if (!Number.isSafeInteger(id) || id <= 0) {
    return res.status(400).json({
      status: "error",
      message: "Identifiant du feu tricolore invalide.",
    });
  }

  try {
    const [result] = await db.execute(
      `
        DELETE FROM feu_tricolore
        WHERE id_feu = ?
      `,
      [id],
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        status: "error",
        message: "Feu tricolore introuvable.",
      });
    }

    return res.status(200).json({
      status: "success",
      message: "Feu tricolore supprimé avec succès.",
    });
  } catch (error) {
    console.error("Delete traffic light error:", error);

    if (
      error.code === "ER_ROW_IS_REFERENCED_2" ||
      error.code === "ER_ROW_IS_REFERENCED"
    ) {
      return res.status(409).json({
        status: "error",
        message:
          "Ce feu est associé à un historique de mission et ne peut pas être supprimé.",
      });
    }

    return res.status(500).json({
      status: "error",
      message: "Impossible de supprimer le feu tricolore.",
    });
  }
}
