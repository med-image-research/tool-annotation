import fs from 'node:fs/promises';
import path from 'node:path';

const USAGE =
  'Usage: node scripts/remove-cases.mjs --ids VX-000018,VX-000389 [--apply] [--azure-only | --db-only]';
const IMAGE_ID_RE = /^[A-Za-z0-9_-]+$/;

function addImageIds(target, raw) {
  for (const part of String(raw || '').split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const normalized = trimmed.replace(/\.jpg$/i, '');
    if (!IMAGE_ID_RE.test(normalized)) {
      throw new Error(`Invalid image_id "${trimmed}".`);
    }
    target.add(normalized);
  }
}

export function parseRemoveCasesArgs(argv) {
  let apply = false;
  let azureOnly = false;
  let dbOnly = false;
  const ids = new Set();

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--apply') {
      apply = true;
    } else if (arg === '--azure-only') {
      azureOnly = true;
    } else if (arg === '--db-only') {
      dbOnly = true;
    } else if (arg === '--id' || arg === '--ids') {
      const value = argv[++i];
      if (!value) {
        throw new Error(`Missing value after ${arg}. ${USAGE}`);
      }
      addImageIds(ids, value);
    } else if (arg.startsWith('--ids=')) {
      addImageIds(ids, arg.slice('--ids='.length));
    } else if (arg.startsWith('--id=')) {
      addImageIds(ids, arg.slice('--id='.length));
    } else {
      throw new Error(`Unknown argument: ${arg}. ${USAGE}`);
    }
  }

  if (azureOnly && dbOnly) {
    throw new Error(`Cannot combine --azure-only and --db-only. ${USAGE}`);
  }
  if (ids.size === 0) {
    throw new Error(`At least one image_id is required. ${USAGE}`);
  }

  return {
    apply,
    removeAzure: !dbOnly,
    removeDb: !azureOnly,
    imageIds: [...ids].sort(),
  };
}

export async function readCaseRemovalSnapshot(sql, imageIds) {
  const [cases, findings, inferences, reviews, counts, signatureRows] =
    await sql.transaction(
      [
        sql`SELECT * FROM cases WHERE image_id = ANY(${imageIds}::text[]) ORDER BY image_id`,
        sql`SELECT * FROM reference_findings WHERE image_id = ANY(${imageIds}::text[]) ORDER BY id`,
        sql`SELECT * FROM model_inferences WHERE image_id = ANY(${imageIds}::text[]) ORDER BY id`,
        sql`SELECT * FROM finding_reviews WHERE image_id = ANY(${imageIds}::text[]) ORDER BY id`,
        sql`SELECT
          (SELECT COUNT(*)::int FROM cases) AS cases,
          (SELECT COUNT(*)::int FROM reference_findings) AS findings,
          (SELECT COUNT(*)::int FROM model_inferences) AS inferences,
          (SELECT COUNT(*)::int FROM finding_reviews) AS reviews,
          (SELECT COUNT(*)::int FROM users) AS doctors`,
        sql`SELECT
          md5(COALESCE(jsonb_agg(to_jsonb(c) ORDER BY image_id), '[]'::jsonb)::text) AS cases_sig,
          (SELECT md5(COALESCE(jsonb_agg(to_jsonb(r) ORDER BY id), '[]'::jsonb)::text)
             FROM finding_reviews r WHERE image_id = ANY(${imageIds}::text[])) AS reviews_sig
          FROM cases c WHERE image_id = ANY(${imageIds}::text[])`,
      ],
      { isolationLevel: 'RepeatableRead', readOnly: true }
    );

  return {
    cases,
    findings,
    inferences,
    reviews,
    counts: counts[0],
    signature: `${signatureRows[0].cases_sig}:${signatureRows[0].reviews_sig}`,
  };
}

export async function writeCaseRemovalBackup(payload) {
  const backupDir = path.resolve(
    '.artifacts',
    'db-backups',
    `${new Date().toISOString().replace(/[:.]/g, '-')}-remove-cases`
  );
  await fs.mkdir(backupDir, { recursive: true });
  const backupFile = path.join(backupDir, 'before-remove.json');
  await fs.writeFile(backupFile, JSON.stringify(payload, null, 2), {
    flag: 'wx',
  });
  return backupFile;
}

export async function deleteCasesInDb(sql, snapshot, imageIds) {
  await sql.transaction([
    sql`LOCK TABLE cases, reference_findings, finding_reviews, model_inferences IN EXCLUSIVE MODE`,
    sql`SELECT 1 / CASE WHEN (
          (SELECT md5(COALESCE(jsonb_agg(to_jsonb(c) ORDER BY image_id), '[]'::jsonb)::text)
             FROM cases c WHERE image_id = ANY(${imageIds}::text[]))
          || ':' ||
          (SELECT md5(COALESCE(jsonb_agg(to_jsonb(r) ORDER BY id), '[]'::jsonb)::text)
             FROM finding_reviews r WHERE image_id = ANY(${imageIds}::text[]))
        ) = ${snapshot.signature} THEN 1 ELSE 0 END`,
    sql`DELETE FROM cases WHERE image_id = ANY(${imageIds}::text[])`,
  ]);

  const [after] = await sql`
    SELECT
      (SELECT COUNT(*)::int FROM cases) AS cases,
      (SELECT COUNT(*)::int FROM reference_findings) AS findings,
      (SELECT COUNT(*)::int FROM model_inferences) AS inferences,
      (SELECT COUNT(*)::int FROM finding_reviews) AS reviews,
      (SELECT COUNT(*)::int FROM users) AS doctors,
      (SELECT COUNT(*)::int FROM cases WHERE image_id = ANY(${imageIds}::text[])) AS remaining_target_cases,
      (SELECT COUNT(*)::int FROM reference_findings WHERE image_id = ANY(${imageIds}::text[])) AS remaining_target_findings,
      (SELECT COUNT(*)::int FROM model_inferences WHERE image_id = ANY(${imageIds}::text[])) AS remaining_target_inferences,
      (SELECT COUNT(*)::int FROM finding_reviews WHERE image_id = ANY(${imageIds}::text[])) AS remaining_target_reviews`;

  const expectedCases = snapshot.counts.cases - snapshot.cases.length;
  const expectedFindings = snapshot.counts.findings - snapshot.findings.length;
  const expectedInferences =
    snapshot.counts.inferences - snapshot.inferences.length;
  const expectedReviews = snapshot.counts.reviews - snapshot.reviews.length;

  if (
    after.remaining_target_cases !== 0 ||
    after.remaining_target_findings !== 0 ||
    after.remaining_target_inferences !== 0 ||
    after.remaining_target_reviews !== 0 ||
    after.cases !== expectedCases ||
    after.findings !== expectedFindings ||
    after.inferences !== expectedInferences ||
    after.reviews !== expectedReviews ||
    after.doctors !== snapshot.counts.doctors
  ) {
    throw new Error(
      'Database removal verification failed; inspect backup before proceeding.'
    );
  }

  return after;
}
