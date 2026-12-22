import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertSasPermission,
  blobStatus,
  buildBlobUrl,
  deleteBlob,
  parseSasBase,
} from '../../scripts/lib/azure-blob.mjs';
import { parseRemoveCasesArgs } from '../../scripts/lib/case-removal.mjs';

test('parseSasBase extracts base, query and sp permissions without mutating URL', () => {
  const parsed = parseSasBase(
    'https://example.blob.core.windows.net/vixrays/?sp=rwd&sv=2026-02-06&sig=abc',
    'AZURE_DELETE_SAS_URL'
  );
  assert.equal(parsed.base, 'https://example.blob.core.windows.net/vixrays');
  assert.equal(parsed.query, '?sp=rwd&sv=2026-02-06&sig=abc');
  assert.equal(parsed.permissions, 'rwd');
  assert.equal(
    buildBlobUrl(parsed.base, parsed.query, 'VX-000018.jpg'),
    'https://example.blob.core.windows.net/vixrays/VX-000018.jpg?sp=rwd&sv=2026-02-06&sig=abc'
  );
});

test('assertSasPermission rejects read-only token when delete permission is required', () => {
  assert.doesNotThrow(() =>
    assertSasPermission('rwd', 'd', 'AZURE_DELETE_SAS_URL')
  );
  assert.throws(
    () => assertSasPermission('rw', 'd', 'AZURE_DELETE_SAS_URL'),
    /missing required SAS permission 'd'/
  );
});

test('deleteBlob treats 404 as already_missing and 202 as deleted', async () => {
  const deleted = await deleteBlob(
    'https://example.invalid/VX-1.jpg?sp=d',
    'VX-1.jpg',
    async () => new Response(null, { status: 202 })
  );
  assert.equal(deleted, 'deleted');

  const missing = await deleteBlob(
    'https://example.invalid/VX-2.jpg?sp=d',
    'VX-2.jpg',
    async () => new Response(null, { status: 404 })
  );
  assert.equal(missing, 'already_missing');

  const status = await blobStatus(
    'https://example.invalid/VX-2.jpg?sp=r',
    async () => new Response(null, { status: 404 })
  );
  assert.deepEqual(status, { exists: false, status: 404 });
});

test('parseRemoveCasesArgs normalizes IDs, defaults to preview, and rejects conflicting flags', () => {
  assert.deepEqual(
    parseRemoveCasesArgs(['--ids', 'VX-000389.jpg, VX-000018, VX-000389']),
    {
      apply: false,
      removeAzure: true,
      removeDb: true,
      imageIds: ['VX-000018', 'VX-000389'],
    }
  );
  assert.throws(() => parseRemoveCasesArgs([]), /At least one image_id/);
  assert.throws(
    () => parseRemoveCasesArgs(['--ids', 'VX-1', '--azure-only', '--db-only']),
    /Cannot combine/
  );
  assert.throws(
    () => parseRemoveCasesArgs(['--ids', '../VX-1']),
    /Invalid image_id/
  );
});
