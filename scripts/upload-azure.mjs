import dns from 'node:dns';
import fs from 'node:fs/promises';
import path from 'node:path';

// Prefer IPv4 on Windows/Node to prevent 10s IPv6 connect timeouts to Azure Blob endpoints
dns.setDefaultResultOrder('ipv4first');

const csvPath = path.join(process.cwd(), 'data', 'ViX-Ray_Cleaned_5400.csv');
const sourceDir = process.env.LOCAL_IMAGES_DIR || 'D:\\uit\\kltn\\requirement_ViX-Ray\\images';
const uploadAll = process.argv.includes('--all');
const skipExisting = process.argv.includes('--skip-existing');
const concurrency = Math.max(1, Number(process.env.UPLOAD_CONCURRENCY || 6));

async function loadSasUrl() {
  if (process.env.AZURE_UPLOAD_SAS_URL?.trim()) return process.env.AZURE_UPLOAD_SAS_URL.trim();
  for (const envFile of ['.env.local', '.env']) {
    try {
      const raw = await fs.readFile(path.join(process.cwd(), envFile), 'utf-8');
      for (const line of raw.split(/\r?\n/)) {
        const match = line.match(/^\s*AZURE_UPLOAD_SAS_URL\s*=\s*(.+)\s*$/);
        if (match) return match[1].trim().replace(/^["']|["']$/g, '');
      }
    } catch {
    }
  }
  return '';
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

async function getTargetFiles() {
  if (uploadAll) {
    const entries = await fs.readdir(sourceDir);
    return entries.filter((name) => /\.(jpg|jpeg|png)$/i.test(name)).sort();
  }
  const csv = await fs.readFile(csvPath, 'utf-8');
  const lines = csv.replace(/^\uFEFF/, '').split(/\r?\n/).slice(1).filter(Boolean);
  const ids = new Set();
  for (const line of lines) {
    const match = line.match(/^(VX-\d+),/);
    if (match) ids.add(`${match[1]}.jpg`);
  }
  return Array.from(ids).sort();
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

async function uploadBlob(base, query, fileName, existingSet) {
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
  const sasUrl = await loadSasUrl();
  if (!sasUrl) {
    console.error('Missing AZURE_UPLOAD_SAS_URL environment variable (or in .env.local).');
    process.exit(1);
  }

  const { base, query } = parseSasBase(sasUrl);
  const files = await getTargetFiles();

  let existingSet = null;
  if (skipExisting) {
    console.log('Checking existing blobs on Azure...');
    existingSet = await listExistingBlobs(base, query);
    if (existingSet) {
      console.log(`Found ${existingSet.size} existing blobs via List API (fast skip).`);
    } else {
      console.log('List permission unavailable on SAS token; falling back to per-file HEAD check.');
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
      const result = await uploadBlob(base, query, current, existingSet);
      if (result === 'skipped') skipped++;
      else uploaded++;

      const done = uploaded + skipped;
      if (done % 100 === 0 || done === files.length) {
        console.log(`Progress: ${done}/${files.length} (uploaded: ${uploaded}, skipped: ${skipped})`);
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  console.log(`Sync completed! Uploaded: ${uploaded}, Skipped: ${skipped}.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
