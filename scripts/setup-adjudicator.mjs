import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import { neon } from '@neondatabase/serverless';
import { loadEnvVar } from './lib/env.mjs';

const url = await loadEnvVar('DATABASE_URL');
if (!url) throw new Error('DATABASE_URL is required');
const sql = neon(url);
const migration = await fs.readFile(
  new URL(
    '../sql/migrations/20261215_adjudicator_review_source.sql',
    import.meta.url
  ),
  'utf8'
);
const key = 'admin';
const id = `doctor_${crypto.createHash('sha256').update(key).digest('hex')}`;
await sql.transaction([
  sql.query(migration),
  sql`INSERT INTO users(id, username, display_name, role, reviewer_slot, is_active)
      VALUES (${id}, ${`doctor:${key}`}, ${key}, 'adjudicator', NULL, true)
      ON CONFLICT (id) DO UPDATE SET role = 'adjudicator', reviewer_slot = NULL, is_active = true`,
]);
console.log(
  await sql`SELECT display_name, role, is_active FROM users WHERE id = ${id}`
);
