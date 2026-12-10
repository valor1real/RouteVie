// ==========================================
// GENERATE HOSPITAL-SCOPED IDENTIFIERS
// ==========================================

export async function getNextHospitalId(connection, id_hopital, type_entite) {
  if (!["AMBULANCE", "CHAUFFEUR"].includes(type_entite)) {
    throw new Error("Invalid entity type.");
  }

  // Create the counter if it does not exist yet.
  // If it exists, leave its current value unchanged.

  await connection.execute(
    `INSERT INTO compteur_identifiant (
       id_hopital,
       type_entite,
       dernier_id
     )
     VALUES (?, ?, 0)
     ON DUPLICATE KEY UPDATE dernier_id = dernier_id`,
    [id_hopital, type_entite],
  );

  // Lock this hospital's counter during the transaction.

  const [rows] = await connection.execute(
    `SELECT dernier_id
     FROM compteur_identifiant
     WHERE id_hopital = ?
       AND type_entite = ?
     FOR UPDATE`,
    [id_hopital, type_entite],
  );

  if (rows.length === 0) {
    throw new Error("Unable to retrieve identifier counter.");
  }

  const nextId = Number(rows[0].dernier_id) + 1;

  // Save the new counter value.

  await connection.execute(
    `UPDATE compteur_identifiant
     SET dernier_id = ?
     WHERE id_hopital = ?
       AND type_entite = ?`,
    [nextId, id_hopital, type_entite],
  );

  return nextId;
}
