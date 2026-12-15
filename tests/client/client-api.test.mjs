import assert from 'node:assert/strict';
import test from 'node:test';
import { createSourceLoader } from '../helpers/load-source.mjs';

const load = createSourceLoader();
const { ApiError, requestJson } = load('client/http.ts');

test('API errors preserve server validation messages and tolerate non-JSON errors', async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () =>
      Response.json({ error: 'Finding requires boxes' }, { status: 422 });
    await assert.rejects(
      requestJson('/api/test'),
      (error) =>
        error instanceof ApiError &&
        error.status === 422 &&
        error.message === 'Finding requires boxes'
    );
    globalThis.fetch = async () =>
      new Response('<html>Unavailable</html>', { status: 503 });
    await assert.rejects(
      requestJson('/api/test'),
      (error) =>
        error instanceof ApiError &&
        error.status === 503 &&
        !error.message.includes('<html>')
    );
    const aborted = new DOMException('Aborted', 'AbortError');
    globalThis.fetch = async () => {
      throw aborted;
    };
    await assert.rejects(
      requestJson('/api/test'),
      (error) => error === aborted
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('finding API encodes identifiers and retains multiline notes and box scores', async () => {
  const originalFetch = globalThis.fetch;
  const requests = [];
  try {
    globalThis.fetch = async (url, init) => {
      requests.push({ url, init });
      return Response.json({ finding: { id: 'value' } });
    };
    const { updateFindingApi } = load('client/findings.api.ts');
    const patch = {
      doctorNote: 'First line\nSecond line',
      boxes: [[0.1, 0.1, 0.5, 0.5]],
      boxScores: [0.82],
    };
    await updateFindingApi('case /1', patch);
    await updateFindingApi('case /1', { reviewDecision: 'rejected' });
    assert.equal(requests[0].url, '/api/findings/case%20%2F1');
    assert.deepEqual(JSON.parse(requests[0].init.body), patch);
    assert.equal(requests[1].init.method, 'PATCH');
    assert.deepEqual(JSON.parse(requests[1].init.body), {
      reviewDecision: 'rejected',
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});
