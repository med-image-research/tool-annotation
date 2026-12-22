import fs from 'node:fs/promises';
import path from 'node:path';
import { neon } from '@neondatabase/serverless';
import {
  blobStatus,
  buildBlobUrl,
  deleteBlob,
  loadAzureSasConfig,
} from './azure-blob.mjs';
import { loadEnvVar } from './env.mjs';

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

async function inspectAzureTargets(azureConfig, imageIds) {
  if (!azureConfig.permissions.includes('r')) {
    return imageIds.map((id) => ({
      imageId: id,
      fileName: `${id}.jpg`,
      status: null,
      exists: null,
    }));
  }

  return Promise.all(
    imageIds.map(async (id) => {
      const fileName = `${id}.jpg`;
      const url = buildBlobUrl(azureConfig.base, azureConfig.query, fileName);
      const result = await blobStatus(url);
      return { imageId: id, fileName, ...result };
    })
  );
}

async function removeAzureBlobs(azureConfig, imageIds) {
  const results = [];
  for (const id of imageIds) {
    const fileName = `${id}.jpg`;
    const url = buildBlobUrl(azureConfig.base, azureConfig.query, fileName);
    const outcome = await deleteBlob(url, fileName);
    const postCheck = azureConfig.permissions.includes('r')
      ? await blobStatus(url)
      : { exists: null, status: null };
    if (postCheck.exists) {
      throw new Error(`Blob ${fileName} still exists after DELETE.`);
    }
    results.push({
      imageId: id,
      fileName,
      outcome,
      postStatus: postCheck.status,
    });
  }
  return results;
}

export async function runCaseRemoval({
  apply,
  removeAzure,
  removeDb,
  imageIds,
  reason,
  metadata = {},
}) {
  const azureConfig = removeAzure ? await loadAzureSasConfig('d') : null;
  let sql = null;
  if (removeDb) {
    const databaseUrl = await loadEnvVar('DATABASE_URL');
    if (!databaseUrl) {
      throw new Error('DATABASE_URL not found in environment or .env.local.');
    }
    sql = neon(databaseUrl);
  }

  const [azurePreview, dbSnapshot] = await Promise.all([
    azureConfig
      ? inspectAzureTargets(azureConfig, imageIds)
      : Promise.resolve(null),
    sql ? readCaseRemovalSnapshot(sql, imageIds) : Promise.resolve(null),
  ]);

  const previewSummary = {
    mode: apply ? 'apply' : 'preview',
    reason,
    targetCount: imageIds.length,
    imageIds,
    ...metadata,
    azure: azurePreview
      ? {
          containerBase: azureConfig.base,
          existingBlobs: azurePreview.filter((item) => item.exists === true)
            .length,
          missingBlobs: azurePreview.filter((item) => item.exists === false)
            .length,
        }
      : 'skipped',
    db: dbSnapshot
      ? {
          beforeCounts: dbSnapshot.counts,
          targetCases: dbSnapshot.cases.length,
          targetFindings: dbSnapshot.findings.length,
          targetInferences: dbSnapshot.inferences.length,
          targetReviews: dbSnapshot.reviews.length,
          missingCaseIds: imageIds.filter(
            (id) => !dbSnapshot.cases.some((c) => c.image_id === id)
          ),
        }
      : 'skipped',
  };

  console.log(JSON.stringify(previewSummary, null, 2));
  if (!apply) return { previewSummary };

  const backupFile = await writeCaseRemovalBackup({
    createdAt: new Date().toISOString(),
    reason,
    imageIds,
    ...metadata,
    azurePreview,
    dbSnapshot: dbSnapshot
      ? {
          counts: dbSnapshot.counts,
          cases: dbSnapshot.cases,
          findings: dbSnapshot.findings,
          inferences: dbSnapshot.inferences,
          reviews: dbSnapshot.reviews,
        }
      : null,
  });

  const azureResults = azureConfig
    ? await removeAzureBlobs(azureConfig, imageIds)
    : 'skipped';

  const dbAfter =
    sql && dbSnapshot && dbSnapshot.cases.length > 0
      ? await deleteCasesInDb(sql, dbSnapshot, imageIds)
      : sql
        ? 'nothing_to_delete'
        : 'skipped';

  const outcome = { backupFile, azureResults, dbAfter };
  console.log(JSON.stringify(outcome, null, 2));
  return outcome;
}
