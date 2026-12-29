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

test('image service keeps CDN redirects for viewing and serves bytes for pixel analysis', async (t) => {
  const original = process.env.IMAGE_CDN_BASE_URL;
  process.env.IMAGE_CDN_BASE_URL = 'https://example.com/xrays?token=test';
  t.after(() => {
    if (original === undefined) delete process.env.IMAGE_CDN_BASE_URL;
    else process.env.IMAGE_CDN_BASE_URL = original;
  });
  const remoteCalls = [];
  const bytes = new Uint8Array([1, 2, 3]);
  const { getXrayImage } = createSourceLoader()('server/images/images.service.ts');
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    remoteCalls.push({ url, options });
    return new Response(bytes, { headers: { 'content-type': 'image/jpeg' } });
  });
  assert.deepEqual(await getXrayImage('VX-1'), {
    kind: 'redirect', url: 'https://example.com/xrays/VX-1.jpg?token=test',
  });
  assert.equal(remoteCalls.length, 0);
  const image = await getXrayImage('VX-1', { pixels: true });
  assert.equal(image.kind, 'file');
  assert.deepEqual(image.data, bytes);
  assert.equal(remoteCalls[0].url, 'https://example.com/xrays/VX-1.jpg?token=test');
});

test('remote image reads distinguish missing files from upstream errors and non-image responses', async (t) => {
  const { readRemoteXray } = createSourceLoader()('server/images/persistence/image-files.repository.ts');
  let response = new Response(null, { status: 404 });
  t.mock.method(globalThis, 'fetch', async () => response);
  assert.equal(await readRemoteXray('https://example.com/a.jpg'), null);
  response = new Response(null, { status: 403 });
  await assert.rejects(readRemoteXray('https://example.com/a.jpg'), /Image source request failed/);
  response = new Response('<html>Unavailable</html>', { headers: { 'content-type': 'text/html' } });
  await assert.rejects(readRemoteXray('https://example.com/a.jpg'), /Image source request failed/);
});

test('pixel route requests bytes instead of a redirect and avoids permanent caching', async () => {
  let options;
  const { GET } = createSourceLoader({
    '@/server/images/images.service': {
      getXrayImage: async (_id, requested) => {
        options = requested;
        return { kind: 'file', data: new Uint8Array([1, 2, 3]) };
      },
    },
  })('app/api/images/[imageId]/route.ts');
  const response = await GET(new Request('http://localhost/api/images/VX-1?pixels=1'), {
    params: Promise.resolve({ imageId: 'VX-1' }),
  });
  assert.deepEqual(options, { pixels: true });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('cache-control'), /private/);
  assert.doesNotMatch(response.headers.get('cache-control'), /immutable/);
});
