import assert from 'node:assert/strict';
import test from 'node:test';
import { QueryClient } from '@tanstack/react-query';
import { createSourceLoader } from '../helpers/load-source.mjs';
import { finding, xrayCase } from '../fixtures/reviews.mjs';

const loadSource = createSourceLoader();
const { deriveCaseSummary, deriveDatasetStats } = loadSource(
  'domain/cases/case-summary.ts'
);
const { snapshotCaseCaches, setOptimisticCase, rollbackCaseCaches } =
  loadSource('hooks/queries/finding-cache.ts');
const { workstationKeys } = loadSource('hooks/queries/query-keys.ts');

test('rolling back a failed case preserves successful changes to another case', async () => {
  const client = new QueryClient();
  try {
    const first = xrayCase();
    const second = xrayCase([finding({ id: 'finding-2', imageId: 'case-2' })], {
      imageId: 'case-2',
    });
    const summaries = [first, second].map(deriveCaseSummary);
    const key = workstationKeys.casesPage({
      page: 1,
      limit: 120,
      filter: 'all',
      q: '',
    });
    client.setQueryData(key, {
      cases: summaries,
      stats: deriveDatasetStats(summaries),
      page: 1,
      limit: 120,
      totalMatched: 2,
    });
    client.setQueryData(workstationKeys.caseDetail(first.imageId), first);
    const snapshot = await snapshotCaseCaches(client, first.imageId);
    setOptimisticCase(client, { ...first, findings: [] });
    const updatedSecond = {
      ...second,
      findings: [finding({ verificationStatus: 'verified' })],
    };
    setOptimisticCase(client, updatedSecond);
    rollbackCaseCaches(client, snapshot);
    const page = client.getQueryData(key);
    assert.deepEqual(page.cases, [
      summaries[0],
      { ...deriveCaseSummary(updatedSecond), aiBboxes: undefined },
    ]);
    assert.deepEqual(page.stats, deriveDatasetStats(page.cases));
    assert.deepEqual(
      client.getQueryData(workstationKeys.caseDetail(first.imageId)),
      first
    );
  } finally {
    client.clear();
  }
});
