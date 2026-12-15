import assert from 'node:assert/strict';
import test from 'node:test';
import { createSourceLoader } from '../helpers/load-source.mjs';

test('image repository falls back only for missing files and exposes real filesystem errors', async () => {
  const calls = [];
  const bytes = new Uint8Array([1, 2, 3]);
  const load = createSourceLoader({
    'node:fs/promises': {
      readFile: async (filename) => {
        calls.push(filename);
        if (calls.length === 1)
          throw Object.assign(new Error('Missing'), { code: 'ENOENT' });
        return bytes;
      },
    },
  });
  const { readLocalXray } = load(
    'server/images/persistence/image-files.repository.ts'
  );
  assert.equal(await readLocalXray('VX-1'), bytes);
  assert.equal(calls.length, 2);
  const failure = Object.assign(new Error('Access denied'), { code: 'EACCES' });
  const denied = createSourceLoader({
    'node:fs/promises': {
      readFile: async () => {
        throw failure;
      },
    },
  })('server/images/persistence/image-files.repository.ts');
  await assert.rejects(
    denied.readLocalXray('VX-1'),
    (error) => error === failure
  );
});

test('image route rejects invalid identifiers and serves files, redirects and missing images', async () => {
  let calls = 0;
  let image = null;
  const load = createSourceLoader({
    '@/server/images/images.service': {
      getXrayImage: async () => {
        calls++;
        return image;
      },
    },
  });
  const { GET } = load('app/api/images/[imageId]/route.ts');
  const get = (imageId) =>
    GET(new Request('http://localhost'), {
      params: Promise.resolve({ imageId }),
    });
  assert.equal((await get('../outside')).status, 400);
  assert.equal(calls, 0);
  assert.equal((await get('VX-1')).status, 404);
  image = { kind: 'file', data: new Uint8Array([1, 2, 3]) };
  const response = await get('VX-1');
  assert.equal(response.headers.get('content-type'), 'image/jpeg');
  assert.match(response.headers.get('cache-control'), /immutable/);
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), image.data);
  image = {
    kind: 'redirect',
    url: 'https://example.com/images/VX-1.jpg?token=test',
  };
  const redirect = await get('VX-1');
  assert.equal(redirect.status, 307);
  assert.equal(redirect.headers.get('location'), image.url);
});
