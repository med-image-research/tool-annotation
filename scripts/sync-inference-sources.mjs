import { neon } from '@neondatabase/serverless';
import { loadEnvVar } from './lib/env.mjs';
import { MODEL_SOURCES, loadModelSource } from './lib/inference-sources.mjs';
import { replaceModelInferences } from './lib/inference-import.repository.mjs';

async function main() {
  const databaseUrl = await loadEnvVar('DATABASE_URL');
  if (!databaseUrl) throw new Error('DATABASE_URL not found');
  const sql = neon(databaseUrl);
  const referenceFindings = await sql`
    SELECT id, image_id, finding_text, original_finding_text
    FROM reference_findings
  `;

  // Validate all sources before changing any model in the database.
  const sources = [];
  for (const source of MODEL_SOURCES) {
    sources.push(await loadModelSource(source, referenceFindings));
  }

  for (const { source, rows, batchModelPairs, stats } of sources) {
    await replaceModelInferences(sql, rows, batchModelPairs, {
      replaceByModel: true,
    });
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
