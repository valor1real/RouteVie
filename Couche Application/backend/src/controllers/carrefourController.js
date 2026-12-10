import { db } from "../config/db.js";

// ==========================================
// TRAFFIC LIGHT FIELDS
// ==========================================

const FEU_FIELDS = `
  f.id_feu,
  f.sens,
  f.latitude,
  f.longitude,

  f.latmin_zone_300m,
  f.latmax_zone_300m,
  f.longmin_zone_300m,
  f.longmax_zone_300m,

  f.latmin_zone_700m,
  f.latmax_zone_700m,
  f.longmin_zone_700m,
  f.longmax_zone_700m,

  f.temps_feu,
  f.id_carrefour AS feu_id_carrefour
`;

// ==========================================
// FORMAT TRAFFIC LIGHT
// ==========================================

function formatFeu(row) {
  if (!row || row.id_feu === null) return null;

  function numberOrNull(value) {
    return value === null || value === undefined ? null : Number(value);
  }

  return {
    id_feu: Number(row.id_feu),
    sens: row.sens,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),

    latmin_zone_300m: numberOrNull(row.latmin_zone_300m),
    latmax_zone_300m: numberOrNull(row.latmax_zone_300m),
    longmin_zone_300m: numberOrNull(row.longmin_zone_300m),
    longmax_zone_300m: numberOrNull(row.longmax_zone_300m),

    latmin_zone_700m: numberOrNull(row.latmin_zone_700m),
    latmax_zone_700m: numberOrNull(row.latmax_zone_700m),
    longmin_zone_700m: numberOrNull(row.longmin_zone_700m),
    longmax_zone_700m: numberOrNull(row.longmax_zone_700m),

    temps_feu: Number(row.temps_feu),
    id_carrefour:
      row.feu_id_carrefour === null ? null : Number(row.feu_id_carrefour),
  };
}

// ==========================================
// VALIDATE CARREFOUR ID
// ==========================================

function validateId(rawId) {
  const id = Number(rawId);

  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

// ==========================================
// VALIDATE CARREFOUR NAME
// ==========================================

function validateName(rawName) {
  const name = typeof rawName === "string" ? rawName.trim() : "";

  if (!name) {
    return {
      valid: false,
      message: "Veuillez saisir le nom du carrefour.",
    };
  }

  if (name.length > 150) {
    return {
      valid: false,
      message: "Le nom du carrefour ne doit pas dépasser 150 caractères.",
    };
  }

  return {
    valid: true,
    name,
  };
}

// ==========================================
// SELECT ONE CARREFOUR WITH ITS TRAFFIC LIGHTS
// ==========================================

async function selectCarrefour(id) {
  const [rows] = await db.execute(
    `
      SELECT
        c.id_carrefour,
        c.nom_carrefour,

        ${FEU_FIELDS}

      FROM carrefour AS c

      LEFT JOIN feu_tricolore AS f
        ON f.id_carrefour = c.id_carrefour

      WHERE c.id_carrefour = ?

      ORDER BY f.id_feu ASC
    `,
    [id],
  );

  if (rows.length === 0) return null;

  return {
    id_carrefour: Number(rows[0].id_carrefour),
    nom_carrefour: rows[0].nom_carrefour,

    feux: rows.filter((row) => row.id_feu !== null).map(formatFeu),
  };
}

// ==========================================
// GET ALL CARREFOURS
// GET /api/carrefours
// ==========================================

export async function getCarrefours(req, res) {
  try {
    const [rows] = await db.execute(
      `
        SELECT
          c.id_carrefour,
          c.nom_carrefour,

          ${FEU_FIELDS}

        FROM carrefour AS c

        LEFT JOIN feu_tricolore AS f
          ON f.id_carrefour = c.id_carrefour

        ORDER BY
          c.id_carrefour ASC,
          f.id_feu ASC
      `,
    );

    const carrefoursMap = new Map();

    for (const row of rows) {
      if (!carrefoursMap.has(row.id_carrefour)) {
        carrefoursMap.set(row.id_carrefour, {
          id_carrefour: Number(row.id_carrefour),
          nom_carrefour: row.nom_carrefour,
          feux: [],
        });
      }

      if (row.id_feu !== null) {
        carrefoursMap.get(row.id_carrefour).feux.push(formatFeu(row));
      }
    }

    const carrefours = Array.from(carrefoursMap.values());

    return res.status(200).json({
      status: "success",
      count: carrefours.length,
      carrefours,
    });
  } catch (error) {
    console.error("Get carrefours error:", error);

    return res.status(500).json({
      status: "error",
      message: "Impossible de récupérer les carrefours.",
    });
  }
}

// ==========================================
// GET ONE CARREFOUR
// GET /api/carrefours/:id
// ==========================================

export async function getCarrefourById(req, res) {
  const id = validateId(req.params.id);

  if (!id) {
    return res.status(400).json({
      status: "error",
      message: "Identifiant du carrefour invalide.",
    });
  }

  try {
    const carrefour = await selectCarrefour(id);

    if (!carrefour) {
      return res.status(404).json({
        status: "error",
        message: "Carrefour introuvable.",
      });
    }

    return res.status(200).json({
      status: "success",
      carrefour,
    });
  } catch (error) {
    console.error("Get carrefour by ID error:", error);

    return res.status(500).json({
      status: "error",
      message: "Impossible de récupérer ce carrefour.",
    });
  }
}

// ==========================================
// CREATE CARREFOUR
// POST /api/carrefours
// ==========================================

export async function createCarrefour(req, res) {
  const validation = validateName(req.body?.nom_carrefour);

  if (!validation.valid) {
    return res.status(400).json({
      status: "error",
      message: validation.message,
    });
  }

  try {
    const [existingRows] = await db.execute(
      `
        SELECT id_carrefour
        FROM carrefour
        WHERE LOWER(nom_carrefour) = LOWER(?)
        LIMIT 1
      `,
      [validation.name],
    );

    if (existingRows.length > 0) {
      return res.status(409).json({
        status: "error",
        message: "Ce carrefour existe déjà.",
      });
    }

    const [result] = await db.execute(
      `
        INSERT INTO carrefour (nom_carrefour)
        VALUES (?)
      `,
      [validation.name],
    );

    const carrefour = await selectCarrefour(result.insertId);

    return res.status(201).json({
      status: "success",
      message: "Carrefour créé avec succès.",
      carrefour,
    });
  } catch (error) {
    console.error("Create carrefour error:", error);

    return res.status(500).json({
      status: "error",
      message: "Impossible de créer le carrefour.",
    });
  }
}

// ==========================================
// UPDATE CARREFOUR
// PUT /api/carrefours/:id
// ==========================================

export async function updateCarrefour(req, res) {
  const id = validateId(req.params.id);
  const validation = validateName(req.body?.nom_carrefour);

  if (!id) {
    return res.status(400).json({
      status: "error",
      message: "Identifiant du carrefour invalide.",
    });
  }

  if (!validation.valid) {
    return res.status(400).json({
      status: "error",
      message: validation.message,
    });
  }

  try {
    const [existingRows] = await db.execute(
      `
        SELECT id_carrefour
        FROM carrefour
        WHERE id_carrefour = ?
        LIMIT 1
      `,
      [id],
    );

    if (existingRows.length === 0) {
      return res.status(404).json({
        status: "error",
        message: "Carrefour introuvable.",
      });
    }

    const [duplicateRows] = await db.execute(
      `
        SELECT id_carrefour
        FROM carrefour
        WHERE LOWER(nom_carrefour) = LOWER(?)
          AND id_carrefour <> ?
        LIMIT 1
      `,
      [validation.name, id],
    );

    if (duplicateRows.length > 0) {
      return res.status(409).json({
        status: "error",
        message: "Un autre carrefour utilise déjà ce nom.",
      });
    }

    await db.execute(
      `
        UPDATE carrefour
        SET nom_carrefour = ?
        WHERE id_carrefour = ?
      `,
      [validation.name, id],
    );

    // The traffic lights keep their id_carrefour.
    // Their displayed carrefour name changes automatically through the JOIN.

    const carrefour = await selectCarrefour(id);

    return res.status(200).json({
      status: "success",
      message: "Carrefour modifié avec succès.",
      carrefour,
    });
  } catch (error) {
    console.error("Update carrefour error:", error);

    return res.status(500).json({
      status: "error",
      message: "Impossible de modifier le carrefour.",
    });
  }
}

// ==========================================
// DELETE CARREFOUR
// DELETE /api/carrefours/:id
// ==========================================

export async function deleteCarrefour(req, res) {
  const id = validateId(req.params.id);

  if (!id) {
    return res.status(400).json({
      status: "error",
      message: "Identifiant du carrefour invalide.",
    });
  }

  try {
    const [existingRows] = await db.execute(
      `
        SELECT id_carrefour
        FROM carrefour
        WHERE id_carrefour = ?
        LIMIT 1
      `,
      [id],
    );

    if (existingRows.length === 0) {
      return res.status(404).json({
        status: "error",
        message: "Carrefour introuvable.",
      });
    }

    const [countRows] = await db.execute(
      `
        SELECT COUNT(*) AS total
        FROM feu_tricolore
        WHERE id_carrefour = ?
      `,
      [id],
    );

    const feuxDissocies = Number(countRows[0].total);

    // Requires ON DELETE SET NULL on the foreign key.
    // The traffic lights are preserved, but become unassigned.

    await db.execute(
      `
        DELETE FROM carrefour
        WHERE id_carrefour = ?
      `,
      [id],
    );

    return res.status(200).json({
      status: "success",
      message: "Carrefour supprimé. Les feux associés ont été désaffectés.",
      feux_dissocies: feuxDissocies,
    });
  } catch (error) {
    console.error("Delete carrefour error:", error);

    if (
      error.code === "ER_ROW_IS_REFERENCED_2" ||
      error.code === "ER_ROW_IS_REFERENCED"
    ) {
      return res.status(409).json({
        status: "error",
        message:
          "Impossible de supprimer ce carrefour. Vérifiez que la clé étrangère utilise ON DELETE SET NULL.",
      });
    }

    return res.status(500).json({
      status: "error",
      message: "Impossible de supprimer le carrefour.",
    });
  }
}
