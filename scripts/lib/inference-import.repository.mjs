export async function importInferenceRuns(sql, runs) {
  if (runs.length === 0) return 0;
  const payload = JSON.stringify(runs);
  await sql`
    INSERT INTO inference_runs (
      run_id, run_batch_id, model_name, model_version, configuration, environment
    )
    SELECT
      x.run_id, x.run_batch_id, x.model_name, x.model_version, x.configuration, x.environment
    FROM jsonb_to_recordset(${payload}::jsonb) AS x(
      run_id text, run_batch_id text, model_name text, model_version text, configuration jsonb, environment jsonb
    )
    ON CONFLICT (run_id) DO UPDATE SET
      run_batch_id = EXCLUDED.run_batch_id,
      model_name = EXCLUDED.model_name,
      model_version = EXCLUDED.model_version,
      configuration = EXCLUDED.configuration,
      environment = EXCLUDED.environment
  `;
  return runs.length;
}

export async function replaceModelInferences(sql, rows, batchModelPairs, options = {}) {
  if (rows.length === 0) return;
  const replaceByModel = Boolean(options.replaceByModel);
  if (replaceByModel && batchModelPairs.length === 0) {
    throw new Error('Model replacement requires at least one batch/model pair');
  }
  const knownRuns = await sql`SELECT run_id FROM inference_runs`;
  const validRunIds = new Set(knownRuns.map((r) => r.run_id));
  const normalizedRows = rows.map((row) => ({
    ...row,
    run_id: validRunIds.has(row.run_id) ? row.run_id : null,
  }));
  const uniqueModelNames = [...new Set(batchModelPairs.map((p) => p.model_name))].map(
    (model_name) => ({ model_name })
  );
  const pairPayload = JSON.stringify(batchModelPairs);
  const modelPayload = JSON.stringify(uniqueModelNames);
  const queries = [
    replaceByModel
      ? sql`
          DELETE FROM model_inferences mi
          USING jsonb_to_recordset(${modelPayload}::jsonb) AS x(
            model_name text
          )
          WHERE mi.model_name = x.model_name
        `
      : sql`
          DELETE FROM model_inferences mi
          USING jsonb_to_recordset(${pairPayload}::jsonb) AS x(
            run_batch_id text, model_name text
          )
          WHERE mi.run_batch_id = x.run_batch_id
            AND mi.model_name = x.model_name
        `,
  ];
  const chunkSize = 1000;
  for (let i = 0; i < normalizedRows.length; i += chunkSize) {
    const payload = JSON.stringify(normalizedRows.slice(i, i + chunkSize));
    queries.push(sql`
      INSERT INTO model_inferences (
        run_id, image_id, finding_id, run_batch_id, model_name, model_version,
        predicted_finding, predicted_boxes, latency_ms, raw_output, is_selected
      )
      SELECT
        x.run_id, x.image_id, x.finding_id, x.run_batch_id, x.model_name, x.model_version,
        x.predicted_finding, x.predicted_boxes, x.latency_ms, x.raw_output, x.is_selected
      FROM jsonb_to_recordset(${payload}::jsonb) AS x(
        run_id text, image_id text, finding_id text, run_batch_id text, model_name text, model_version text,
        predicted_finding text, predicted_boxes jsonb, latency_ms int, raw_output jsonb, is_selected boolean
      )
    `);
  }
  if (replaceByModel && uniqueModelNames.length > 0) {
    queries.push(sql`
      DELETE FROM inference_runs ir
      USING jsonb_to_recordset(${modelPayload}::jsonb) AS x(
        model_name text
      )
      WHERE ir.model_name = x.model_name
        AND NOT EXISTS (
          SELECT 1 FROM model_inferences mi
          WHERE mi.run_id = ir.run_id
        )
    `);
  }
  // Keep the previous batch intact if any insert fails.
  await sql.transaction(queries);
}
