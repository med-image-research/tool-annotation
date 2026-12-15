import assert from 'node:assert/strict';
import test from 'node:test';
import { setTimeout } from 'node:timers/promises';
import { MutationObserver, QueryClient } from '@tanstack/react-query';
import { createSourceLoader } from '../helpers/load-source.mjs';
import { finding, reviewer, xrayCase } from '../fixtures/reviews.mjs';

const firstBox = [0.1, 0.1, 0.4, 0.4];
const secondBox = [0.5, 0.5, 0.8, 0.8];

async function until(check) {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (check()) return;
    await setTimeout(1);
  }
  assert.fail('Expected mutation state was not reached');
}

function fixture() {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  const writes = [];
  const load = createSourceLoader({
    '@tanstack/react-query': {
      useQueryClient: () => client,
      useMutation: (options) => options,
    },
    '@/client/findings.api': {
      updateFindingApi: (_id, patch) =>
        new Promise((resolve, reject) =>
          writes.push({ patch, resolve, reject })
        ),
    },
  });
  const { workstationKeys } = load('hooks/queries/query-keys.ts');
  const key = workstationKeys.caseDetail('case-1');
  const { applyFindingPatch } = load('domain/findings/finding-updates.ts');
  const { deriveViewerCaseSummary } = load('domain/cases/viewer-summary.ts');
  const base = xrayCase();
  client.setQueryData(key, base);
  const options = load(
    'hooks/queries/useFindingMutations.ts'
  ).useUpdateFindingMutation(reviewer);
  const observer = new MutationObserver(client, options);
  const edit = (boxes) =>
    observer.mutate({
      imageId: 'case-1',
      findingId: 'finding-1',
      patch: { boxes },
    });
  const response = (patch) => {
    const updated = applyFindingPatch(finding(), patch, reviewer, 'now');
    return {
      finding: updated,
      caseSummary: deriveViewerCaseSummary(xrayCase([updated]), reviewer),
    };
  };
  return { client, key, writes, edit, response };
}

test('an earlier save response preserves a newer queued box edit', async () => {
  const f = fixture();
  try {
    const first = f.edit([firstBox]);
    await until(() => f.writes.length === 1);
    const second = f.edit([firstBox, secondBox]);
    await until(
      () => f.client.getQueryData(f.key).findings[0].boxes.length === 2
    );
    f.writes[0].resolve(f.response(f.writes[0].patch));
    await first;
    assert.deepEqual(f.client.getQueryData(f.key).findings[0].boxes, [
      firstBox,
      secondBox,
    ]);
    await until(() => f.writes.length === 2);
    f.writes[1].resolve(f.response(f.writes[1].patch));
    await second;
    assert.deepEqual(f.client.getQueryData(f.key).findings[0].boxes, [
      firstBox,
      secondBox,
    ]);
  } finally {
    f.client.clear();
  }
});

test('a failed earlier save does not roll back a newer queued edit', async () => {
  const f = fixture();
  try {
    const first = f.edit([firstBox]).catch((error) => error);
    await until(() => f.writes.length === 1);
    const second = f.edit([firstBox, secondBox]);
    await until(
      () => f.client.getQueryData(f.key).findings[0].boxes.length === 2
    );
    f.writes[0].reject(new Error('First request failed'));
    assert.equal((await first).message, 'First request failed');
    assert.deepEqual(f.client.getQueryData(f.key).findings[0].boxes, [
      firstBox,
      secondBox,
    ]);
    await until(() => f.writes.length === 2);
    f.writes[1].resolve(f.response(f.writes[1].patch));
    await second;
    assert.deepEqual(f.client.getQueryData(f.key).findings[0].boxes, [
      firstBox,
      secondBox,
    ]);
  } finally {
    f.client.clear();
  }
});
