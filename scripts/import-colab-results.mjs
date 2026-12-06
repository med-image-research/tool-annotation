import fs from 'node:fs/promises';
import path from 'node:path';
import { neon } from '@neondatabase/serverless';
import { loadEnvVar } from './lib/env.mjs';
import { parseInferenceRuns, prepareColabResults } from './lib/colab-results.mjs';
import { importInferenceRuns, replaceModelInferences } from './lib/inference-import.repository.mjs';

function parseArgs(argv) {
  let inputFile = null;
  let modelName = null;
  let replaceByModel = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--replace-model') {
      replaceByModel = true;
    } else if (arg === '--model') {
      modelName = argv[i + 1] ?? null;
      if (!modelName || modelName.startsWith('--')) throw new Error('Missing value for --model');
      i++;
    } else if (arg.startsWith('--model=')) {
      modelName = arg.slice('--model='.length);
    } else if (!arg.startsWith('--') && !inputFile) {
      inputFile = arg;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (modelName !== null && !modelName.trim()) throw new Error('Missing value for --model');
  if (replaceByModel && !modelName) throw new Error('--replace-model requires --model');

  return { inputFile, modelName, replaceByModel };
}

async function main() {
  const { inputFile, modelName, replaceByModel } = parseArgs(process.argv.slice(2));
  if (!inputFile) {
    throw new Error(
      'Usage: node scripts/import-colab-results.mjs <path-to-json-or-jsonl> [--model <modelName>] [--replace-model]'
    );
  }
  const absPath = path.resolve(inputFile);
  const raw = (await fs.readFile(absPath, 'utf-8')).replace(/^\uFEFF/, '');
  const databaseUrl = await loadEnvVar('DATABASE_URL');
  if (!databaseUrl) throw new Error('DATABASE_URL not found');
  const sql = neon(databaseUrl);

  if (absPath.toLowerCase().endsWith('.jsonl') || !raw.trim().startsWith('[')) {
    if (replaceByModel) throw new Error('--replace-model only applies to inference result JSON');
    const runs = parseInferenceRuns(raw, { modelName });
    if (modelName && runs.length === 0) throw new Error(`No runs found for ${modelName}`);
    const count = await importInferenceRuns(sql, runs);
    console.log(JSON.stringify({ importedRuns: count, modelName }));
    return;
  }

  const items = JSON.parse(raw);
  const defaultBatchId = `colab-${new Date().toISOString().slice(0, 10)}`;
  const rfRows = await sql`
    SELECT id, image_id, finding_text, original_finding_text
    FROM reference_findings
  `;
  const { rows, batchModelPairs, stats } = prepareColabResults(items, rfRows, defaultBatchId, {
    modelName,
  });
  if (modelName && rows.length === 0) throw new Error(`No inference rows found for ${modelName}`);
  await replaceModelInferences(sql, rows, batchModelPairs, { replaceByModel });
  console.log(
    JSON.stringify({
      imported: rows.length,
      ...stats,
      batchesModels: batchModelPairs,
      replaceByModel,
    })
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
