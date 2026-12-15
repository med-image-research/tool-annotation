import fs from 'node:fs/promises';
import { neon } from '@neondatabase/serverless';
import { loadEnvVar } from './lib/env.mjs';

const databaseUrl = await loadEnvVar('DATABASE_URL');
if (!databaseUrl) throw new Error('DATABASE_URL not found');
const sql = neon(databaseUrl);
for (const filename of [
  '20261213_simplify_doctors_and_inferences.sql',
  '20261214_remove_demo_users.sql',
]) {
  const source = await fs.readFile(
    new URL(`../sql/migrations/${filename}`, import.meta.url),
    'utf8'
  );
  const statements = source
    .replace(/^--.*$/gm, '')
    .split(';')
    .map((statement) => statement.trim())
    .filter(Boolean);
  await sql.transaction(statements.map((statement) => sql.query(statement)));
}
console.log(
  'Migration complete: name-only identities, no execution logs or demo accounts. Model predictions and real doctors’ reviews preserved.'
);
