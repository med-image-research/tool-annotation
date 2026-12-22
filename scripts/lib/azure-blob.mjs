import dns from 'node:dns';
import { loadEnvVar } from './env.mjs';

// Prefer IPv4 on Windows/Node to prevent 10s IPv6 connect timeouts to Azure Blob endpoints.
dns.setDefaultResultOrder('ipv4first');

export async function loadAzureSasConfig(
  requiredPerm,
  envNames = ['AZURE_DELETE_SAS_URL', 'AZURE_UPLOAD_SAS_URL']
) {
  for (const name of envNames) {
    const value = await loadEnvVar(name);
    if (!value) continue;
    const parsed = parseSasBase(value, name);
    assertSasPermission(parsed.permissions, requiredPerm, name);
    return parsed;
  }
  throw new Error(
    `Missing ${envNames.join(' or ')} with SAS permission "${requiredPerm}".`
  );
}

export function parseSasBase(sasUrl, envName = 'AZURE_SAS_URL') {
  const trimmed = String(sasUrl || '').trim();
  const qIndex = trimmed.indexOf('?');
  if (qIndex < 0) {
    throw new Error(`${envName} must include a ?sas query token.`);
  }
  const base = trimmed.slice(0, qIndex).replace(/\/+$/, '');
  const query = trimmed.slice(qIndex);
  const params = new URLSearchParams(query.slice(1));
  return {
    base,
    query,
    permissions: params.get('sp') || '',
  };
}

export function assertSasPermission(
  permissions,
  requiredPerm,
  envName = 'AZURE_SAS_URL'
) {
  if (permissions && !permissions.includes(requiredPerm)) {
    throw new Error(
      `${envName} is missing required SAS permission '${requiredPerm}' (sp=${permissions}).`
    );
  }
}

export function buildBlobUrl(base, query, fileName) {
  return `${base}/${encodeURIComponent(fileName)}${query}`;
}

export async function fetchWithRetry(
  url,
  options,
  maxAttempts = 5,
  fetchImpl = fetch
) {
  let lastErr;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetchImpl(url, {
        ...options,
        signal: AbortSignal.timeout(30000),
      });
      if ((res.status === 429 || res.status >= 500) && attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, 800 * attempt));
        continue;
      }
      return res;
    } catch (error) {
      lastErr = error;
      if (attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
      }
    }
  }
  throw lastErr;
}

export async function listExistingBlobs(base, query, fetchImpl = fetch) {
  const existing = new Set();
  const sasParams = query.startsWith('?') ? query.slice(1) : query;
  let marker = '';

  try {
    do {
      const markerParam = marker ? `&marker=${encodeURIComponent(marker)}` : '';
      const listUrl = `${base}?restype=container&comp=list&maxresults=5000${markerParam}&${sasParams}`;
      const res = await fetchWithRetry(listUrl, { method: 'GET' }, 3, fetchImpl);
      if (!res.ok) return null;

      const xml = await res.text();
      for (const match of xml.matchAll(/<Name>([^<]+)<\/Name>/g)) {
        existing.add(match[1]);
      }
      const nextMatch = xml.match(/<NextMarker>([^<]+)<\/NextMarker>/);
      marker = nextMatch ? nextMatch[1] : '';
    } while (marker);

    return existing;
  } catch {
    return null;
  }
}

export async function blobStatus(targetUrl, fetchImpl = fetch) {
  const res = await fetchWithRetry(targetUrl, { method: 'HEAD' }, 4, fetchImpl);
  return { exists: res.ok, status: res.status };
}

export async function blobExists(targetUrl, fetchImpl = fetch) {
  const { exists } = await blobStatus(targetUrl, fetchImpl);
  return exists;
}

export async function uploadBlobBytes(targetUrl, body, label, fetchImpl = fetch) {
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
    5,
    fetchImpl
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Upload failed for ${label} (${res.status}): ${text}`);
  }
}

export async function deleteBlob(targetUrl, label, fetchImpl = fetch) {
  const res = await fetchWithRetry(targetUrl, { method: 'DELETE' }, 5, fetchImpl);
  if (res.status === 404) return 'already_missing';
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Delete failed for ${label} (${res.status}): ${text}`);
  }
  return 'deleted';
}
