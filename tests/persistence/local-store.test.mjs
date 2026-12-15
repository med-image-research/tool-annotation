import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createSourceLoader } from '../helpers/load-source.mjs';
import { finding, xrayCase } from '../fixtures/reviews.mjs';

test('local persistence serializes edits and recovers after failed operations', async (t) => {
  const originalCwd = process.cwd();
  const directory = await fs.mkdtemp(
    path.join(os.tmpdir(), 'vixray-store-test-')
  );
  const dataDirectory = path.join(directory, 'data');
  await fs.mkdir(dataDirectory);
  process.chdir(directory);

  try {
    const loadSource = createSourceLoader();
    const { deriveCaseSummary } = loadSource('domain/cases/case-summary.ts');
    const findings = [finding(), finding({ id: 'finding-2', rfIndex: 2 })];
    const currentCase = xrayCase(findings);
    const casesPath = path.join(dataDirectory, 'cases-store.json');
    const findingsPath = path.join(dataDirectory, 'findings-store.json');
    await fs.writeFile(
      casesPath,
      JSON.stringify([{ ...currentCase, ...deriveCaseSummary(currentCase) }])
    );
    await fs.writeFile(findingsPath, JSON.stringify(findings));
    const {
      updateLocalFinding,
      getLocalCaseDetail,
      getLocalStats,
      listLocalCases,
      verifyLocalCaseFindings,
    } = loadSource('server/persistence/local/local-store.ts');
    const { readLocalStore, mutateLocalStore } = loadSource(
      'server/persistence/local/local-store.persistence.ts'
    );

    await t.test(
      'concurrent edits to different findings both survive',
      async () => {
        await Promise.all([
          updateLocalFinding(
            'finding-1',
            { doctorNote: 'first' },
            undefined,
            'now'
          ),
          updateLocalFinding(
            'finding-2',
            { doctorNote: 'second' },
            undefined,
            'now'
          ),
        ]);
        const result = await getLocalCaseDetail('case-1');
        assert.deepEqual(
          result.findings.map((f) => f.doctorNote),
          ['first', 'second']
        );
      }
    );

    await t.test(
      'adopted box confidence and summary counters persist',
      async () => {
        const boxes = [[0.1, 0.1, 0.5, 0.5]];
        await updateLocalFinding(
          'finding-1',
          { boxes, boxScores: [0.9] },
          boxes,
          'later'
        );
        assert.deepEqual(
          (await getLocalCaseDetail('case-1')).findings[0].boxScores,
          [0.9]
        );
        assert.equal((await getLocalStats()).manualFindings, 1);
      }
    );

    await t.test(
      'removing all abnormal boxes resets local verification',
      async () => {
        await updateLocalFinding(
          'finding-1',
          { verificationStatus: 'verified' },
          undefined,
          'verified'
        );
        assert.equal(
          (await getLocalCaseDetail('case-1')).findings[0].verificationStatus,
          'verified'
        );
        await updateLocalFinding('finding-1', { boxes: [] }, [], 'cleared');
        const result = await getLocalCaseDetail('case-1');
        assert.equal(result.findings[0].verificationStatus, 'pending');
        assert.equal(result.verifiedFindings, 0);
      }
    );

    await t.test(
      'a rejected mutation does not block later mutations',
      async () => {
        await assert.rejects(
          mutateLocalStore(() => {
            throw new Error('expected failure');
          }),
          /expected failure/
        );
        await updateLocalFinding(
          'finding-2',
          { doctorNote: 'recovered' },
          undefined,
          'later'
        );
        assert.equal(
          (await getLocalCaseDetail('case-1')).findings[1].doctorNote,
          'recovered'
        );
      }
    );

    await t.test(
      'a failed disk write does not poison the operation queue',
      async () => {
        const temporaryPath = `${casesPath}.tmp`;
        await fs.mkdir(temporaryPath);
        await assert.rejects(
          updateLocalFinding(
            'finding-1',
            { doctorNote: 'unsaved' },
            undefined,
            'later'
          )
        );
        await fs.rmdir(temporaryPath);
        await updateLocalFinding(
          'finding-1',
          { doctorNote: 'saved' },
          undefined,
          'later'
        );
        assert.equal(
          (await getLocalCaseDetail('case-1')).findings[0].doctorNote,
          'saved'
        );
      }
    );

    await t.test(
      'named doctors retain separate local reviews and can resume by identity',
      async () => {
        const doctor = {
          id: 'doctor_a',
          username: 'a',
          displayName: 'A',
          role: 'reviewer',
          reviewerSlot: null,
        };
        const other = {
          ...doctor,
          id: 'doctor_b',
          username: 'b',
          displayName: 'B',
        };
        const boxes = [[0.2, 0.2, 0.7, 0.7]];
        const note = [
          'Nhận xét của bác sĩ:',
          'Dòng nhận xét thứ hai.',
          '',
          'Đề nghị đối chiếu thêm.',
        ].join('\n');
        await updateLocalFinding(
          'finding-1',
          { boxes, doctorNote: note },
          boxes,
          'now',
          doctor
        );
        await updateLocalFinding(
          'finding-1',
          { doctorNote: 'B note' },
          undefined,
          'now',
          other
        );
        const first = (await getLocalCaseDetail('case-1', doctor)).findings[0];
        const second = (await getLocalCaseDetail('case-1', other)).findings[0];
        assert.deepEqual(first.boxes, boxes);
        assert.equal(first.doctorNote, note);
        const reloaded = createSourceLoader()(
          'server/persistence/local/local-store.ts'
        );
        assert.equal(
          (await reloaded.getLocalCaseDetail('case-1', doctor)).findings[0]
            .doctorNote,
          note
        );
        assert.deepEqual(second.boxes, []);
        assert.equal(second.doctorNote, 'B note');
        assert.equal(
          (await getLocalCaseDetail('case-1')).findings[0].reviews.length,
          2
        );
        const params = {
          page: 1,
          limit: 120,
          filter: 'in_progress',
          split: 'all',
          q: '',
        };
        const ownPage = await listLocalCases(params, doctor);
        const otherPage = await listLocalCases(params, other);
        assert.equal(ownPage.cases[0].totalBboxes, 1);
        assert.equal(ownPage.stats.totalBboxes, 1);
        assert.equal(ownPage.cases[0].reviewedFindings, 0);
        assert.equal(otherPage.cases[0].totalBboxes, 0);
        assert.equal(first.boxCount, ownPage.cases[0].totalBboxes);
        await updateLocalFinding(
          'finding-2',
          { reviewDecision: 'rejected' },
          undefined,
          'now',
          doctor
        );
        const confirmed = await verifyLocalCaseFindings(
          'case-1',
          'verified',
          'later',
          doctor
        );
        assert.equal(confirmed.caseSummary.consensusStatus, 'resolved');
        assert.equal(confirmed.caseSummary.reviewedFindings, 2);
        assert.equal(
          (await listLocalCases({ ...params, filter: 'verified' }, doctor))
            .totalMatched,
          1
        );
        assert.equal(
          (await listLocalCases({ ...params, filter: 'verified' }, other))
            .totalMatched,
          0
        );
        assert.equal(
          (await listLocalCases({ ...params, filter: 'in_progress' }, doctor))
            .totalMatched,
          0
        );
      }
    );

    await t.test(
      'concurrent rejection and update retain both shared findings',
      async () => {
        await Promise.all([
          updateLocalFinding(
            'finding-1',
            { reviewDecision: 'rejected' },
            undefined,
            'later',
            {
              id: 'rejecting-reviewer',
              username: 'rejecting-reviewer',
              displayName: 'Reviewer',
              role: 'reviewer',
              reviewerSlot: null,
            }
          ),
          updateLocalFinding(
            'finding-2',
            { doctorNote: 'kept' },
            undefined,
            'later'
          ),
        ]);
        const result = await getLocalCaseDetail('case-1');
        assert.equal(result.findings.length, 2);
        assert.equal(
          result.findings.find((f) => f.id === 'finding-2').doctorNote,
          'kept'
        );
        assert.equal(
          result.findings
            .find((f) => f.id === 'finding-1')
            .reviews.find((r) => r.userId === 'rejecting-reviewer').decision,
          'rejected'
        );
        assert.equal((await getLocalStats()).totalFindings, 2);
      }
    );

    await t.test(
      'invalid saved JSON is reported without overwriting user data',
      async () => {
        const invalidJson = '{broken';
        await fs.writeFile(findingsPath, invalidJson);
        await assert.rejects(readLocalStore(), SyntaxError);
        assert.equal(await fs.readFile(findingsPath, 'utf8'), invalidJson);
      }
    );
  } finally {
    process.chdir(originalCwd);
    assert.equal(path.dirname(directory), os.tmpdir());
    assert.ok(path.basename(directory).startsWith('vixray-store-test-'));
    await fs.rm(directory, { recursive: true, force: true });
  }
});
