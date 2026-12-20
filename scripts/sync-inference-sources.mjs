import { neon } from '@neondatabase/serverless';
import { loadEnvVar } from './lib/env.mjs';
import {
  MODEL_SOURCES,
  loadModelSource,
  selectModelSources,
} from './lib/inference-sources.mjs';
import {
  cleanupStaleInferences,
  replaceModelInferences,
} from './lib/inference-import.repository.mjs';

async function main() {
  const selectedSources = selectModelSources(process.argv.slice(2));
  const databaseUrl = await loadEnvVar('DATABASE_URL');
  if (!databaseUrl) throw new Error('DATABASE_URL not found');
  const sql = neon(databaseUrl);
  const referenceFindings = await sql`
    SELECT id, image_id, finding_text, original_finding_text, abnormality_status
    FROM reference_findings
  `;

  // Validate all selected sources before mutating any model in the database.
  const preparedSources = [];
  for (const source of selectedSources) {
    preparedSources.push(await loadModelSource(source, referenceFindings));
  }

  const prunedRows = await cleanupStaleInferences(
    sql,
    MODEL_SOURCES.map((source) => source.modelName)
  );
  if (prunedRows > 0) {
    console.log(JSON.stringify({ prunedStaleRows: prunedRows }));
  }

  for (const { source, rows, stats } of preparedSources) {
    await replaceModelInferences(sql, source.modelName, rows);
    console.log(
      JSON.stringify({
        modelName: source.modelName,
        runsFile: source.runsFile,
        resultsFile: source.resultsFile,
        imported: rows.length,
        ...stats,
      })
    );
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
