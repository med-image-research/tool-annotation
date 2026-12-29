import { neon } from '@neondatabase/serverless';
import { loadEnvVar } from './lib/env.mjs';
import {
  MODEL_SOURCES,
  loadModelSource,
} from './lib/inference-sources.mjs';
import { parseInferenceSyncOptions } from './lib/inference-sync-options.mjs';
import {
  cleanupStaleInferences,
  loadInferenceReferences,
  replaceModelInferences,
} from './lib/inference-import.repository.mjs';

async function main() {
  const { dryRun, sources: selectedSources } = parseInferenceSyncOptions(
    process.argv.slice(2),
    MODEL_SOURCES
  );
  const databaseUrl = await loadEnvVar('DATABASE_URL');
  if (!databaseUrl) throw new Error('DATABASE_URL not found');
  const sql = neon(databaseUrl);
  const { referenceFindings, caseImageIds } = await loadInferenceReferences(sql);

  // Validate all selected sources before mutating any model in the database.
  const preparedSources = [];
  for (const source of selectedSources) {
    preparedSources.push(
      await loadModelSource(source, referenceFindings, { caseImageIds })
    );
  }

  if (!dryRun) {
    const prunedRows = await cleanupStaleInferences(
      sql,
      MODEL_SOURCES.map((source) => source.modelName)
    );
    if (prunedRows > 0) {
      console.log(JSON.stringify({ prunedStaleRows: prunedRows }));
    }
  }

  for (const { source, rows, stats } of preparedSources) {
    if (!dryRun) await replaceModelInferences(sql, source.modelName, rows);
    console.log(
      JSON.stringify({
        mode: dryRun ? 'dry-run' : 'apply',
        modelName: source.modelName,
        resultsFile: source.resultsFile,
        orientationResultsFile: source.orientationResultsFile,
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
