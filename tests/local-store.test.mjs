import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createSourceLoader } from './helpers/load-source.mjs';
import { finding, xrayCase } from './fixtures.mjs';

test('local persistence serializes edits and recovers after failed operations', async (t) => {
  const originalCwd = process.cwd();
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'vixray-store-test-'));
  const dataDirectory = path.join(directory, 'data');
  await fs.mkdir(dataDirectory);
  process.chdir(directory);

  try {
    const loadSource = createSourceLoader();
    const { deriveCaseSummary } = loadSource('domain/case-summary.ts');
    const findings = [finding(), finding({ id: 'finding-2', rfIndex: 2 })];
    const currentCase = xrayCase(findings);
    const casesPath = path.join(dataDirectory, 'cases-store.json');
    const findingsPath = path.join(dataDirectory, 'findings-store.json');
    await fs.writeFile(casesPath, JSON.stringify([{ ...currentCase, ...deriveCaseSummary(currentCase) }]));
    await fs.writeFile(findingsPath, JSON.stringify(findings));
    const { updateLocalFinding, getLocalCaseDetail, getLocalStats, deleteLocalFinding } = loadSource('server/local-store.ts');
    const { readLocalStore, mutateLocalStore } = loadSource('server/local-store.persistence.ts');

    await t.test('concurrent edits to different findings both survive', async () => {
      await Promise.all([
        updateLocalFinding('finding-1', { doctorNote: 'first' }, undefined, 'now'),
        updateLocalFinding('finding-2', { doctorNote: 'second' }, undefined, 'now'),
      ]);
      const result = await getLocalCaseDetail('case-1');
      assert.deepEqual(result.findings.map((f) => f.doctorNote), ['first', 'second']);
    });

    await t.test('adopted box confidence and summary counters persist', async () => {
      const boxes = [[0.1, 0.1, 0.5, 0.5]];
      await updateLocalFinding('finding-1', { boxes, boxScores: [0.9] }, boxes, 'later');
      assert.deepEqual((await getLocalCaseDetail('case-1')).findings[0].boxScores, [0.9]);
      assert.equal((await getLocalStats()).manualFindings, 1);
    });

    await t.test('removing all abnormal boxes resets local verification', async () => {
      await updateLocalFinding('finding-1', { verificationStatus: 'verified' }, undefined, 'verified');
      assert.equal((await getLocalCaseDetail('case-1')).findings[0].verificationStatus, 'verified');
      await updateLocalFinding('finding-1', { boxes: [] }, [], 'cleared');
      const result = await getLocalCaseDetail('case-1');
      assert.equal(result.findings[0].verificationStatus, 'pending');
      assert.equal(result.verifiedFindings, 0);
    });

    await t.test('a rejected mutation does not block later mutations', async () => {
      await assert.rejects(mutateLocalStore(() => { throw new Error('expected failure'); }), /expected failure/);
      await updateLocalFinding('finding-2', { doctorNote: 'recovered' }, undefined, 'later');
      assert.equal((await getLocalCaseDetail('case-1')).findings[1].doctorNote, 'recovered');
    });

    await t.test('a failed disk write does not poison the operation queue', async () => {
      const temporaryPath = `${casesPath}.tmp`;
      await fs.mkdir(temporaryPath);
      await assert.rejects(updateLocalFinding('finding-1', { doctorNote: 'unsaved' }, undefined, 'later'));
      await fs.rmdir(temporaryPath);
      await updateLocalFinding('finding-1', { doctorNote: 'saved' }, undefined, 'later');
      assert.equal((await getLocalCaseDetail('case-1')).findings[0].doctorNote, 'saved');
    });

    await t.test('concurrent deletion and update preserve the remaining finding', async () => {
      await Promise.all([
        deleteLocalFinding('finding-1'),
        updateLocalFinding('finding-2', { doctorNote: 'kept' }, undefined, 'later'),
      ]);
      const result = await getLocalCaseDetail('case-1');
      assert.equal(result.findings.length, 1);
      assert.equal(result.findings[0].doctorNote, 'kept');
      assert.equal((await getLocalStats()).totalFindings, 1);
    });

    await t.test('invalid saved JSON is reported without overwriting user data', async () => {
      const invalidJson = '{broken';
      await fs.writeFile(findingsPath, invalidJson);
      await assert.rejects(readLocalStore(), SyntaxError);
      assert.equal(await fs.readFile(findingsPath, 'utf8'), invalidJson);
    });
  } finally {
    process.chdir(originalCwd);
    assert.equal(path.dirname(directory), os.tmpdir());
    assert.ok(path.basename(directory).startsWith('vixray-store-test-'));
    await fs.rm(directory, { recursive: true, force: true });
  }
});
