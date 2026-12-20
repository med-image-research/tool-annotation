import dns from 'node:dns';
import fs from 'node:fs/promises';
import path from 'node:path';
import { CLEANED_DATASET_FILENAME } from '../src/shared/cleaned-dataset.mjs';
import { getCsvImageIds } from '../src/shared/csv.mjs';
import { loadEnvVar } from './lib/env.mjs';

// Prefer IPv4 on Windows/Node to prevent 10s IPv6 connect timeouts to Azure Blob endpoints
dns.setDefaultResultOrder('ipv4first');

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

function parseSasBase(sasUrl) {
  const trimmed = sasUrl.trim();
  const qIndex = trimmed.indexOf('?');
  if (qIndex < 0) {
    throw new Error('AZURE_UPLOAD_SAS_URL must include a ?sas query token.');
  }
  return {
    base: trimmed.slice(0, qIndex).replace(/\/+$/, ''),
    query: trimmed.slice(qIndex),
  };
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

async function fetchWithRetry(url, options, maxAttempts = 5) {
  let lastErr;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch(url, {
        ...options,
        signal: AbortSignal.timeout(30000),
      });
      if (res.status === 429 || res.status >= 500) {
        if (attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, 800 * attempt));
          continue;
        }
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 1000 * attempt));
      }
    }
  }
  throw lastErr;
}

async function listExistingBlobs(base, query) {
  const existing = new Set();
  const sasParams = query.startsWith('?') ? query.slice(1) : query;
  let marker = '';

  try {
    do {
      const markerParam = marker ? `&marker=${encodeURIComponent(marker)}` : '';
      const listUrl = `${base}?restype=container&comp=list&maxresults=5000${markerParam}&${sasParams}`;
      const res = await fetchWithRetry(listUrl, { method: 'GET' }, 3);
      if (!res.ok) return null;

      const xml = await res.text();
      for (const m of xml.matchAll(/<Name>([^<]+)<\/Name>/g)) {
        existing.add(m[1]);
      }
      const nextMatch = xml.match(/<NextMarker>([^<]+)<\/NextMarker>/);
      marker = nextMatch ? nextMatch[1] : '';
    } while (marker);

    return existing;
  } catch {
    return null;
  }
}

async function blobExists(targetUrl) {
  const res = await fetchWithRetry(targetUrl, { method: 'HEAD' }, 4);
  return res.ok;
}

async function uploadBlob(
  sourceDir,
  base,
  query,
  fileName,
  skipExisting,
  existingSet
) {
  const targetUrl = `${base}/${encodeURIComponent(fileName)}${query}`;

  if (skipExisting) {
    if (existingSet) {
      if (existingSet.has(fileName)) return 'skipped';
    } else if (await blobExists(targetUrl)) {
      return 'skipped';
    }
  }

  const filePath = path.join(sourceDir, fileName);
  const body = await fs.readFile(filePath);
  const res = await fetchWithRetry(
    targetUrl,
    {
      method: 'PUT',
      headers: {
        'x-ms-blob-type': 'BlockBlob',
        'Content-Type': 'image/jpeg',
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
      body,
    },
    5
  );

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Upload failed for ${fileName} (${res.status}): ${text}`);
  }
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

  const { base, query } = parseSasBase(sasUrl);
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
