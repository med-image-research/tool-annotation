import assert from 'node:assert/strict';
import test from 'node:test';
import { createSourceLoader } from './helpers/load-source.mjs';

const { mapInferenceRunMeta } = createSourceLoader()('server/mappers.ts');

test('run metadata reads RadVLM configuration without environment metadata', () => {
  assert.deepEqual(mapInferenceRunMeta({
    runId: 'radvlm-run',
    configuration: { gpu: 'NVIDIA L4', batch_size: 1, compute_dtype: 'float16' },
    environment: null,
  }), {
    runId: 'radvlm-run',
    gpu: 'NVIDIA L4',
    batchSize: 1,
    quantization: undefined,
    computeDtype: 'float16',
    timingType: undefined,
  });
});

test('GPU mapping preserves environment precedence and falls back to configuration', () => {
  const cases = [
    { environment: { gpu: 'environment GPU' }, configuration: { gpu: 'config GPU' }, expected: 'environment GPU' },
    { environment: null, configuration: { environment: { gpu: 'nested GPU' }, gpu: 'config GPU' }, expected: 'nested GPU' },
    { environment: {}, configuration: { gpu: 'config GPU' }, expected: 'config GPU' },
    { environment: { gpu: 42 }, configuration: { gpu: 'config GPU' }, expected: 'config GPU' },
    { environment: { gpu: 42 }, configuration: { gpu: false }, expected: undefined },
    { environment: null, configuration: null, expected: undefined },
  ];

  for (const { environment, configuration, expected } of cases) {
    assert.equal(mapInferenceRunMeta({ runId: 'run', environment, configuration }).gpu, expected);
  }
});

test('missing run metadata remains null', () => {
  assert.equal(mapInferenceRunMeta(), null);
  assert.equal(mapInferenceRunMeta(null), null);
});
