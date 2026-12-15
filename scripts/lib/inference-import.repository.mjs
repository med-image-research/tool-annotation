export async function replaceModelInferences(
  sql,
  rows,
  batchModelPairs,
  options = {}
) {
  if (rows.length === 0) return;
  const replaceByModel = Boolean(options.replaceByModel);
  if (replaceByModel && batchModelPairs.length === 0) {
    throw new Error('Model replacement requires at least one batch/model pair');
  }
  const modelPayload = JSON.stringify(
    [...new Set(batchModelPairs.map((p) => p.model_name))].map(
      (model_name) => ({ model_name })
    )
  );
  const pairPayload = JSON.stringify(batchModelPairs);
  const queries = [
    replaceByModel
      ? sql`DELETE FROM model_inferences mi
        USING jsonb_to_recordset(${modelPayload}::jsonb) AS x(model_name text)
        WHERE mi.model_name = x.model_name`
      : sql`DELETE FROM model_inferences mi
        USING jsonb_to_recordset(${pairPayload}::jsonb) AS x(run_batch_id text, model_name text)
        WHERE mi.run_batch_id = x.run_batch_id AND mi.model_name = x.model_name`,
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
        is_selected: row.is_selected,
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
  // The previous batch remains intact if any insert fails.
  await sql.transaction(queries);
}
