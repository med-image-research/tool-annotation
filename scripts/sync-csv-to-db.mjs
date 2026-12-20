import fs from 'node:fs/promises';
import path from 'node:path';
import { neon } from '@neondatabase/serverless';
import {
  CLEANED_DATASET_FILENAME,
  parseCleaned5400Csv,
} from '../src/shared/cleaned-dataset.mjs';
import { loadEnvVar } from './lib/env.mjs';
import {
  ensureDatasetSchema,
  seedDataset,
} from './lib/dataset-import.repository.mjs';

async function main() {
  const databaseUrl = await loadEnvVar('DATABASE_URL');
  if (!databaseUrl)
    throw new Error('DATABASE_URL not found in environment or .env.local');
  const [csv, schemaSql] = await Promise.all([
    fs.readFile(
      path.join(process.cwd(), 'data', CLEANED_DATASET_FILENAME),
      'utf8'
    ),
    fs.readFile(path.join(process.cwd(), 'sql', 'schema.sql'), 'utf8'),
  ]);
  const dataset = parseCleaned5400Csv(csv);
  if (!dataset.cases.length) throw new Error('CSV contains no cases');
  const sql = neon(databaseUrl);
  await ensureDatasetSchema(sql, schemaSql);
  const inserted = await seedDataset(sql, dataset);
  console.log(
    'Dataset sync completed; existing annotations preserved:',
    inserted
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
