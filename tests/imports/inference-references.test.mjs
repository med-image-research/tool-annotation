import assert from 'node:assert/strict';
import test from 'node:test';
import { loadInferenceReferences } from '../../scripts/lib/inference-import.repository.mjs';

test('import references use a shared read-only snapshot and retain cases with no findings', async () => {
  const referenceFindings = [{ id: 'VX-1-RF1', image_id: 'VX-1' }];
  let transactionOptions;
  const sql = (strings) => ({ text: strings.join('?') });
  sql.transaction = async (queries, options) => {
    transactionOptions = options;
    assert.match(queries[0].text, /FROM reference_findings/);
    assert.match(queries[1].text, /FROM cases/);
    return [referenceFindings, [{ image_id: 'VX-1' }, { image_id: 'VX-EMPTY' }]];
  };
  const result = await loadInferenceReferences(sql);
  assert.deepEqual(transactionOptions, {
    readOnly: true,
    isolationLevel: 'RepeatableRead',
  });
  assert.equal(result.referenceFindings, referenceFindings);
  assert.deepEqual(result.caseImageIds, new Set(['VX-1', 'VX-EMPTY']));
});
