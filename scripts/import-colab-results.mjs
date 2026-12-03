import fs from 'node:fs/promises';
import path from 'node:path';
import { neon } from '@neondatabase/serverless';
import { loadEnvVar } from './lib/env.mjs';
import { parseInferenceRuns, prepareColabResults } from './lib/colab-results.mjs';
import { importInferenceRuns, replaceModelInferences } from './lib/inference-import.repository.mjs';

async function main() {
  const inputFile = process.argv[2];
  if (!inputFile) {
    throw new Error('Usage: node scripts/import-colab-results.mjs <path-to-json-or-jsonl>');
  }
  const absPath = path.resolve(inputFile);
  const raw = (await fs.readFile(absPath, 'utf-8')).replace(/^\uFEFF/, '');
  const databaseUrl = await loadEnvVar('DATABASE_URL');
  if (!databaseUrl) throw new Error('DATABASE_URL not found');
  const sql = neon(databaseUrl);

  if (absPath.toLowerCase().endsWith('.jsonl') || !raw.trim().startsWith('[')) {
    const count = await importInferenceRuns(sql, parseInferenceRuns(raw));
    console.log(JSON.stringify({ importedRuns: count }));
    return;
  }

  const items = JSON.parse(raw);
  const defaultBatchId = `colab-${new Date().toISOString().slice(0, 10)}`;
  const rfRows = await sql`
    SELECT id, image_id, finding_text, original_finding_text
    FROM reference_findings
  `;
  const { rows, batchModelPairs, stats } = prepareColabResults(items, rfRows, defaultBatchId);
  await replaceModelInferences(sql, rows, batchModelPairs);
  console.log(JSON.stringify({ imported: rows.length, ...stats, batchesModels: batchModelPairs }));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
