import assert from 'node:assert/strict';
import test from 'node:test';
import { createSourceLoader } from '../helpers/load-source.mjs';
import { reviewer } from '../fixtures/reviews.mjs';

test('case list passes the signed-in doctor and personal progress filter to the service', async () => {
  const calls = [];
  const load = createSourceLoader({
    'next/server': { connection: async () => {} },
    '@/server/auth/auth.service': { getSessionUser: async () => reviewer },
    '@/server/cases/cases.service': {
      listCases: async (...args) => {
        calls.push(args);
        return { cases: [] };
      },
    },
  });
  const response = await load('app/api/cases/route.ts').GET({
    nextUrl: new URL('http://localhost/api/cases?filter=in_progress'),
  });
  assert.equal(response.status, 200);
  assert.equal(calls[0][0].filter, 'in_progress');
  assert.equal(calls[0][1], reviewer);
});

test('case list, case detail and export reject missing sessions before reading data', async () => {
  let reads = 0;
  const read = async () => {
    reads++;
    throw new Error('Unexpected data read');
  };
  const load = createSourceLoader({
    'next/server': { connection: async () => {} },
    '@/server/auth/auth.service': { getSessionUser: async () => null },
    '@/server/cases/cases.service': { listCases: read, getCaseDetail: read },
    '@/server/findings/findings.service': { getAllFindingsForExport: read },
  });
  for (const file of [
    'cases/route.ts',
    'cases/[imageId]/route.ts',
    'export/route.ts',
  ]) {
    const { GET } = load(`app/api/${file}`);
    const response = await GET(new Request('http://localhost/api/cases'), {
      params: Promise.resolve({ imageId: 'case-1' }),
    });
    assert.equal(response.status, 401, file);
    assert.ok((await response.json()).error);
  }
  assert.equal(reads, 0);
});

test('case detail passes the authenticated doctor to the projection service', async () => {
  const calls = [];
  const load = createSourceLoader({
    'next/server': { connection: async () => {} },
    '@/server/auth/auth.service': { getSessionUser: async () => reviewer },
    '@/server/cases/cases.service': {
      getCaseDetail: async (...args) => {
        calls.push(args);
        return { imageId: args[0] };
      },
    },
  });
  const { GET } = load('app/api/cases/[imageId]/route.ts');
  const response = await GET(new Request('http://localhost'), {
    params: Promise.resolve({ imageId: 'case-1' }),
  });
  assert.deepEqual(calls, [['case-1', reviewer]]);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), { xrayCase: { imageId: 'case-1' } });
});
