export async function loadInferenceReferences(sql) {
  const [referenceFindings, cases] = await sql.transaction(
    [
      sql`SELECT id, image_id, finding_text, original_finding_text, abnormality_status
          FROM reference_findings`,
      sql`SELECT image_id FROM cases`,
    ],
    { readOnly: true, isolationLevel: 'RepeatableRead' }
  );
  return {
    referenceFindings,
    caseImageIds: new Set(cases.map((item) => item.image_id)),
  };
}

export async function replaceModelInferences(sql, modelName, rows) {
  const normalizedModel = String(modelName ?? '').trim();
  if (!normalizedModel) {
    throw new Error('Model replacement requires a non-empty modelName');
  }
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error(`No inference rows provided for ${normalizedModel}`);
  }
  for (const row of rows) {
    if (row.model_name !== normalizedModel) {
      throw new Error(
        `Row model "${row.model_name}" does not match target model "${normalizedModel}"`
      );
    }
    if (!row.finding_id) {
      throw new Error(
        `Inference row for ${normalizedModel} (${row.image_id}) is missing finding_id`
      );
    }
  }

  const queries = [
    sql`DELETE FROM model_inferences WHERE model_name = ${normalizedModel}`,
  ];

  for (let i = 0; i < rows.length; i += 1000) {
    const payload = JSON.stringify(
      rows.slice(i, i + 1000).map((row) => ({
        image_id: row.image_id,
        finding_id: row.finding_id,
        run_batch_id: row.run_batch_id,
        model_name: row.model_name,
        model_version: row.model_version,
        predicted_finding: row.predicted_finding,
        predicted_boxes: row.predicted_boxes,
        is_selected: Boolean(row.is_selected),
      }))
    );
    queries.push(sql`
      INSERT INTO model_inferences (
        image_id, finding_id, run_batch_id, model_name, model_version,
        predicted_finding, predicted_boxes, is_selected
      ) SELECT x.image_id, x.finding_id, x.run_batch_id, x.model_name, x.model_version,
        x.predicted_finding, x.predicted_boxes, x.is_selected
      FROM jsonb_to_recordset(${payload}::jsonb) AS x(
        image_id text, finding_id text, run_batch_id text, model_name text, model_version text,
        predicted_finding text, predicted_boxes jsonb, is_selected boolean
      )
    `);
  }

  // Previous predictions for this model remain intact if any insert chunk fails.
  await sql.transaction(queries);
}

export async function cleanupStaleInferences(sql, allowedModelNames) {
  if (!Array.isArray(allowedModelNames) || allowedModelNames.length === 0) {
    throw new Error('cleanupStaleInferences requires at least one allowed model');
  }
  const deleted = await sql`
    DELETE FROM model_inferences
    WHERE NOT (model_name = ANY(${allowedModelNames}::text[]))
       OR finding_id IS NULL
    RETURNING id
  `;
  return deleted.length;
}
