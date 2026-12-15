import assert from 'node:assert/strict';
import test from 'node:test';
import { QueryClient } from '@tanstack/react-query';
import { createSourceLoader } from '../helpers/load-source.mjs';

const { caseDetailQueryOptions } = createSourceLoader()(
  'hooks/queries/query-keys.ts'
);

test('opening a prefetched case reuses the same request and cache entry', async () => {
  const originalFetch = globalThis.fetch;
  const requests = [];
  const client = new QueryClient();
  const value = { imageId: 'case /1', findings: [] };
  try {
    globalThis.fetch = async (url, init) => {
      requests.push({ url, init });
      return Response.json({ xrayCase: value });
    };
    const background = caseDetailQueryOptions(value.imageId, 'low');
    const foreground = caseDetailQueryOptions(value.imageId);
    const pending = client.prefetchQuery(background);
    assert.deepEqual(await client.fetchQuery(foreground), value);
    await pending;
    assert.deepEqual(await client.fetchQuery(foreground), value);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].url, '/api/cases/case%20%2F1');
    assert.equal(requests[0].init.priority, 'low');
    assert.ok(requests[0].init.signal instanceof AbortSignal);
  } finally {
    globalThis.fetch = originalFetch;
    client.clear();
  }
});
