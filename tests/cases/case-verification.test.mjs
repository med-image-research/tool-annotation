import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createSourceLoader } from '../helpers/load-source.mjs';
import { finding, reviewer, xrayCase } from '../fixtures/reviews.mjs';

const load = createSourceLoader();
const { assertCaseReadyForVerification, IncompleteCaseReviewError } = load(
  'domain/cases/case-review.ts'
);
const box = [0.1, 0.1, 0.5, 0.5];
const review = (overrides = {}) => ({
  userId: reviewer.id,
  decision: 'draft',
  boxesSnapshot: [box],
  findingTextSnapshot: 'Finding',
  abnormalityTagSnapshot: 'BẤT THƯỜNG',
  note: '',
  ...overrides,
});

test('case approval requires the current doctor’s boxes, even when canonical or another doctor’s boxes exist', () => {
  for (const reviews of [[], [review({ userId: 'another-doctor' })]]) {
    assert.throws(
      () =>
        assertCaseReadyForVerification(
          [finding({ boxes: [box], reviews })],
          'verified',
          reviewer
        ),
      (error) =>
        error instanceof IncompleteCaseReviewError &&
        error.findingId === 'finding-1'
    );
  }
  assert.doesNotThrow(() =>
    assertCaseReadyForVerification(
      [finding({ reviews: [review()] })],
      'verified',
      reviewer
    )
  );
});

test('case approval respects edited normal labels and existing rejections; reopening does not need boxes', () => {
  for (const item of [
    review({ boxesSnapshot: [], abnormalityTagSnapshot: 'BÌNH THƯỜNG' }),
    review({ boxesSnapshot: [], decision: 'rejected' }),
  ]) {
    assert.doesNotThrow(() =>
      assertCaseReadyForVerification(
        [finding({ reviews: [item] })],
        'verified',
        reviewer
      )
    );
  }
  assert.doesNotThrow(() =>
    assertCaseReadyForVerification([finding()], 'pending', reviewer)
  );
});

test('failed local case approval leaves every finding and file unchanged', async () => {
  const originalCwd = process.cwd();
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'vixray-verify-'));
  try {
    await fs.mkdir(path.join(directory, 'data'));
    process.chdir(directory);
    const findings = [
      finding({ id: 'ready', reviews: [review()] }),
      finding({ id: 'missing' }),
    ];
    const initial = [
      JSON.stringify([xrayCase(findings)]),
      JSON.stringify(findings),
    ];
    const filenames = ['data/cases-store.json', 'data/findings-store.json'];
    await Promise.all(
      filenames.map((name, index) => fs.writeFile(name, initial[index]))
    );
    const { verifyLocalCaseFindings } = load(
      'server/persistence/local/local-store.ts'
    );
    await assert.rejects(
      verifyLocalCaseFindings('case-1', 'verified', 'now', reviewer),
      IncompleteCaseReviewError
    );
    assert.deepEqual(
      await Promise.all(filenames.map((name) => fs.readFile(name, 'utf8'))),
      initial
    );
  } finally {
    process.chdir(originalCwd);
    assert.equal(path.dirname(directory), os.tmpdir());
    await fs.rm(directory, { recursive: true, force: true });
  }
});
