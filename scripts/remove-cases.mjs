import { neon } from '@neondatabase/serverless';
import {
  blobStatus,
  buildBlobUrl,
  deleteBlob,
  loadAzureSasConfig,
} from './lib/azure-blob.mjs';
import {
  deleteCasesInDb,
  parseRemoveCasesArgs,
  readCaseRemovalSnapshot,
  writeCaseRemovalBackup,
} from './lib/case-removal.mjs';
import { loadEnvVar } from './lib/env.mjs';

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

async function main() {
  const { apply, removeAzure, removeDb, imageIds } = parseRemoveCasesArgs(
    process.argv.slice(2)
  );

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
    azureConfig ? inspectAzureTargets(azureConfig, imageIds) : Promise.resolve(null),
    sql ? readCaseRemovalSnapshot(sql, imageIds) : Promise.resolve(null),
  ]);

  const previewSummary = {
    mode: apply ? 'apply' : 'preview',
    targetCount: imageIds.length,
    imageIds,
    azure: azurePreview
      ? {
          containerBase: azureConfig.base,
          existingBlobs: azurePreview.filter((item) => item.exists === true).length,
          missingBlobs: azurePreview.filter((item) => item.exists === false).length,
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
  if (!apply) return;

  const backupFile = await writeCaseRemovalBackup({
    createdAt: new Date().toISOString(),
    imageIds,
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

  console.log(
    JSON.stringify(
      {
        backupFile,
        azureResults,
        dbAfter,
      },
      null,
      2
    )
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
