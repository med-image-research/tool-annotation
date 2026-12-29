import assert from 'node:assert/strict';
import test from 'node:test';
import { parseInferenceSyncOptions } from '../../scripts/lib/inference-sync-options.mjs';

const sources = [
  { modelName: 'CURE' },
  { modelName: 'MedGrounder' },
  { modelName: 'RadVLM' },
];

test('sync defaults to all sources and applies ordered, unique model filters', () => {
  assert.deepEqual(parseInferenceSyncOptions([], sources), {
    dryRun: false,
    sources,
  });
  assert.deepEqual(
    parseInferenceSyncOptions(
      ['--model', 'CURE', '--model=MedGrounder,CURE'],
      sources
    ).sources,
    [sources[0], sources[1]]
  );
});

test('dry-run and the package runner separator work with model selection', () => {
  assert.deepEqual(
    parseInferenceSyncOptions(['--', '--dry-run', '--model', 'RadVLM'], sources),
    { dryRun: true, sources: [sources[2]] }
  );
  assert.deepEqual(parseInferenceSyncOptions(['--dry-run'], sources), {
    dryRun: true,
    sources,
  });
});

test('invalid flags and missing model values fail instead of changing the write scope', () => {
  for (const argv of [
    ['--model'], ['--model', '--dry-run'], ['--model='], ['--model', ','],
  ]) {
    assert.throws(
      () => parseInferenceSyncOptions(argv, sources),
      /Missing value for --model/
    );
  }
  assert.throws(
    () => parseInferenceSyncOptions(['--model', 'Unknown'], sources),
    /Unknown model/
  );
  assert.throws(
    () => parseInferenceSyncOptions(['--unknown'], sources),
    /Unknown argument/
  );
});
