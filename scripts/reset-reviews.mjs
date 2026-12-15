import fs from 'node:fs/promises';
import path from 'node:path';
import { neon } from '@neondatabase/serverless';
import { loadEnvVar } from './lib/env.mjs';
import { parseCleaned5400Csv } from '../src/shared/cleaned-dataset.mjs';

const databaseUrl = await loadEnvVar('DATABASE_URL');
if (!databaseUrl) throw new Error('DATABASE_URL is required');
const sql = neon(databaseUrl);
const affected = `SELECT id FROM reference_findings WHERE box_count <> 0 OR boxes <> '[]'::jsonb OR verification_status <> 'pending' OR consensus_status <> 'pending' OR doctor_note <> '' OR finding_text <> original_finding_text OR id IN (SELECT finding_id FROM finding_reviews)`;
const snapshot = await sql.transaction(
  [
    sql`SELECT * FROM finding_reviews ORDER BY id`,
    sql.query(
      `SELECT * FROM reference_findings WHERE id IN (${affected}) ORDER BY id`
    ),
    sql.query(
      `SELECT * FROM cases WHERE image_id IN (SELECT image_id FROM reference_findings WHERE id IN (${affected})) ORDER BY image_id`
    ),
    sql`SELECT (SELECT COUNT(*)::int FROM cases) AS cases, (SELECT COUNT(*)::int FROM reference_findings) AS findings, (SELECT COUNT(*)::int FROM users) AS doctors, (SELECT COUNT(*)::int FROM model_inferences) AS inferences`,
    sql`SELECT md5(COALESCE(jsonb_agg(to_jsonb(r) ORDER BY id), '[]'::jsonb)::text) AS signature FROM finding_reviews r`,
  ],
  { isolationLevel: 'RepeatableRead', readOnly: true }
);
const [reviews, findings, cases, counts, signature] = snapshot;
console.log(
  JSON.stringify({
    mode: process.argv.includes('--apply') ? 'apply' : 'preview',
    reviews: reviews.length,
    affectedFindings: findings.length,
    affectedCases: cases.length,
    preserved: counts[0],
  })
);
if (process.argv.includes('--apply')) {
  const dataset = parseCleaned5400Csv(
    await fs.readFile(
      new URL('../data/ViX-Ray_Cleaned_5400.csv', import.meta.url),
      'utf8'
    )
  );
  const originals = new Map(dataset.findings.map((f) => [f.id, f]));
  const resetRows = findings.map((f) => {
    const original = originals.get(f.id);
    if (!original) throw new Error(`Original finding missing in CSV: ${f.id}`);
    return {
      id: f.id,
      text: original.findingText,
      tag: original.abnormalityTag,
      status: original.abnormalityStatus,
    };
  });
  const backupDir = path.resolve(
    '.artifacts',
    'db-backups',
    new Date().toISOString().replace(/[:.]/g, '-')
  );
  await fs.mkdir(backupDir, { recursive: true });
  await fs.writeFile(
    path.join(backupDir, 'before-reset.json'),
    JSON.stringify(
      {
        createdAt: new Date().toISOString(),
        reviews,
        findings,
        cases,
        counts: counts[0],
      },
      null,
      2
    ),
    { flag: 'wx' }
  );
  const imageIds = cases.map((c) => c.image_id);
  await sql.transaction([
    sql`LOCK TABLE finding_reviews, reference_findings, cases IN EXCLUSIVE MODE`,
    // Reject concurrent edits made after the backup instead of deleting them.
    sql`SELECT 1 / CASE WHEN md5(COALESCE(jsonb_agg(to_jsonb(r) ORDER BY id), '[]'::jsonb)::text) = ${signature[0].signature} THEN 1 ELSE 0 END FROM finding_reviews r`,
    sql`DELETE FROM finding_reviews`,
    sql`UPDATE reference_findings rf SET finding_text = x.text, abnormality_tag = x.tag, abnormality_status = x.status, boxes = '[]'::jsonb, box_scores = '[]'::jsonb, box_count = 0, verification_status = 'pending', consensus_status = 'pending', final_reviewer_id = NULL, doctor_note = '', updated_at = NOW() FROM jsonb_to_recordset(${JSON.stringify(resetRows)}::jsonb) AS x(id text, text text, tag text, status text) WHERE rf.id = x.id`,
    sql`UPDATE cases c SET total_bboxes = 0, verified_findings = 0, conflict_findings = 0, consensus_status = 'pending', resolved_by = NULL, resolved_at = NULL, updated_at = NOW(), abnormal_findings = agg.abnormal, normal_findings = agg.normal, suspicious_findings = agg.suspicious, uncertain_findings = agg.uncertain FROM (SELECT image_id, COUNT(*) FILTER (WHERE abnormality_status = 'abnormal')::int AS abnormal, COUNT(*) FILTER (WHERE abnormality_status = 'normal')::int AS normal, COUNT(*) FILTER (WHERE abnormality_status = 'suspicious')::int AS suspicious, COUNT(*) FILTER (WHERE abnormality_status = 'uncertain')::int AS uncertain FROM reference_findings GROUP BY image_id) agg WHERE agg.image_id = c.image_id AND c.image_id = ANY(${imageIds}::text[])`,
  ]);
  const [after] =
    await sql`SELECT (SELECT COUNT(*)::int FROM finding_reviews) AS reviews, (SELECT COUNT(*)::int FROM cases) AS cases, (SELECT COUNT(*)::int FROM reference_findings) AS findings, (SELECT COUNT(*)::int FROM users) AS doctors, (SELECT COUNT(*)::int FROM model_inferences) AS inferences, (SELECT COUNT(*)::int FROM reference_findings WHERE box_count <> 0 OR verification_status <> 'pending' OR doctor_note <> '' OR consensus_status <> 'pending') AS annotated_findings`;
  if (
    after.reviews !== 0 ||
    after.annotated_findings !== 0 ||
    Object.entries(counts[0]).some(([key, value]) => after[key] !== value)
  )
    throw new Error(
      'Reset verification failed; inspect the backup and database.'
    );
  console.log(
    JSON.stringify({ after, backup: path.join(backupDir, 'before-reset.json') })
  );
}
