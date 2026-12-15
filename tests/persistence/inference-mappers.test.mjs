import assert from 'node:assert/strict';
import test from 'node:test';
import { createSourceLoader } from '../helpers/load-source.mjs';
const { mapInferenceEntity } = createSourceLoader()(
  'server/persistence/postgres/mappers.ts'
);

test('prediction mapping preserves boxes and confidence without exposing execution logs', () => {
  const mapped = mapInferenceEntity({
    id: 1,
    imageId: 'VX-1',
    findingId: 'VX-1-RF1',
    modelName: 'CURE',
    modelVersion: 'v1',
    runBatchId: 'batch',
    predictedFinding: 'Finding',
    predictedBoxes: [{ box: [0.1, 0.2, 0.5, 0.6], confidence: 0.85 }],
    isSelected: false,
    createdAt: new Date('2026-12-13T00:00:00Z'),
    runId: 'legacy',
    rawOutput: 'do not expose',
    latencyMs: 100,
  });
  assert.deepEqual(mapped.predictedBoxes, [
    { box: [0.1, 0.2, 0.5, 0.6], confidence: 0.85, label: undefined },
  ]);
  for (const key of ['runId', 'rawOutput', 'latencyMs', 'runMeta'])
    assert.equal(key in mapped, false);
});
