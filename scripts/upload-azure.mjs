import fs from 'node:fs/promises';
import path from 'node:path';
import { CLEANED_DATASET_FILENAME } from '../src/shared/cleaned-dataset.mjs';
import { getCsvImageIds } from '../src/shared/csv.mjs';
import {
  blobExists,
  buildBlobUrl,
  listExistingBlobs,
  parseSasBase,
  uploadBlobBytes,
} from './lib/azure-blob.mjs';
import { loadEnvVar } from './lib/env.mjs';

const csvPath = path.join(process.cwd(), 'data', CLEANED_DATASET_FILENAME);
const concurrency = Math.max(1, Number(process.env.UPLOAD_CONCURRENCY || 6));

function parseArgs(argv) {
  let uploadAll = false;
  let skipExisting = false;
  for (const arg of argv) {
    if (arg === '--all') {
      uploadAll = true;
    } else if (arg === '--skip-existing') {
      skipExisting = true;
    } else {
      throw new Error(
        `Unknown argument: ${arg}. Usage: node scripts/upload-azure.mjs [--all] [--skip-existing]`
      );
    }
  }
  return { uploadAll, skipExisting };
}

async function getTargetFiles(sourceDir, uploadAll) {
  if (uploadAll) {
    const entries = await fs.readdir(sourceDir);
    return entries.filter((name) => /\.(jpg|jpeg|png)$/i.test(name)).sort();
  }
  const csv = await fs.readFile(csvPath, 'utf-8');
  return getCsvImageIds(csv)
    .map((id) => `${id}.jpg`)
    .sort();
}

async function uploadBlob(
  sourceDir,
  base,
  query,
  fileName,
  skipExisting,
  existingSet
) {
  const targetUrl = buildBlobUrl(base, query, fileName);

  if (skipExisting) {
    if (existingSet) {
      if (existingSet.has(fileName)) return 'skipped';
    } else if (await blobExists(targetUrl)) {
      return 'skipped';
    }
  }

  const filePath = path.join(sourceDir, fileName);
  const body = await fs.readFile(filePath);
  await uploadBlobBytes(targetUrl, body, fileName);
  return 'uploaded';
}

async function main() {
  const { uploadAll, skipExisting } = parseArgs(process.argv.slice(2));
  const sasUrl = await loadEnvVar('AZURE_UPLOAD_SAS_URL');
  if (!sasUrl) {
    throw new Error(
      'Missing AZURE_UPLOAD_SAS_URL environment variable (or in .env.local).'
    );
  }
  const sourceDir =
    (await loadEnvVar('LOCAL_IMAGES_DIR')) ||
    path.resolve('..', '..', 'images');

  const { base, query } = parseSasBase(sasUrl, 'AZURE_UPLOAD_SAS_URL');
  const files = await getTargetFiles(sourceDir, uploadAll);

  let existingSet = null;
  if (skipExisting) {
    console.log('Checking existing blobs on Azure...');
    existingSet = await listExistingBlobs(base, query);
    if (existingSet) {
      console.log(
        `Found ${existingSet.size} existing blobs via List API (fast skip).`
      );
    } else {
      console.log(
        'List permission unavailable on SAS token; falling back to per-file HEAD check.'
      );
    }
  }

  console.log(
    `Syncing ${files.length} images from ${sourceDir} -> ${base} (concurrency=${concurrency}, skipExisting=${skipExisting})...`
  );

  let index = 0;
  let uploaded = 0;
  let skipped = 0;

  async function worker() {
    while (index < files.length) {
      const current = files[index++];
      const result = await uploadBlob(
        sourceDir,
        base,
        query,
        current,
        skipExisting,
        existingSet
      );
      if (result === 'skipped') skipped++;
      else uploaded++;

      const done = uploaded + skipped;
      if (done % 100 === 0 || done === files.length) {
        console.log(
          `Progress: ${done}/${files.length} (uploaded: ${uploaded}, skipped: ${skipped})`
        );
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  console.log(`Sync completed! Uploaded: ${uploaded}, Skipped: ${skipped}.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
