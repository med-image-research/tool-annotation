import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
import { requireLocalData } from '../helpers/local-data.mjs';
import {
  CLEANED_DATASET_FILENAME,
  parseCleaned5400Csv,
} from '../../src/shared/cleaned-dataset.mjs';
import {
  ensureDatasetSchema,
  seedDataset,
} from '../../scripts/lib/dataset-import.repository.mjs';

const header =
  'image_id,split,Atomic Finding (có nhãn),Atomic Impression (có nhãn)\n';

test('shared dataset parser retains Vietnamese labels, multiline findings and consistent counts', () => {
  const parsed = parseCleaned5400Csv(
    header +
      'VX-1,train,"1. [BẤT THƯỜNG] Finding one\n2. [BÌNH THƯỜNG] Finding two\n3. [NGHI NGỜ] Finding three",[CHƯA RÕ] Impression'
  );
  assert.deepEqual(
    parsed.findings.map((item) => [item.id, item.abnormalityStatus]),
    [
      ['VX-1-RF1', 'abnormal'],
      ['VX-1-RF2', 'normal'],
      ['VX-1-RF3', 'suspicious'],
    ]
  );
  assert.equal(parsed.cases[0].totalFindings, 3);
  assert.equal(parsed.cases[0].manualFindings, 2);
  assert.equal(
    parsed.cases[0].atomicImpression[0].abnormalityStatus,
    'uncertain'
  );
  assert.throws(
    () => parseCleaned5400Csv('image_id\nVX-1'),
    /missing.*Atomic Finding/
  );
  assert.throws(
    () => parseCleaned5400Csv(header + '../outside,train,[BẤT THƯỜNG] Text,'),
    /Invalid CSV image_id/
  );
  assert.throws(
    () => parseCleaned5400Csv(header + 'VX-1,train,Text,\nVX-1,train,Text,'),
    /Duplicate CSV image_id/
  );
});

test('the shared parser accepts every case and finding in the actual seed dataset', async (context) => {
  const filename = new URL(`../../data/${CLEANED_DATASET_FILENAME}`, import.meta.url);
  if (!(await requireLocalData(context, [filename]))) return;
  const text = await fs.readFile(filename, 'utf8');
  const parsed = parseCleaned5400Csv(text);
  assert.equal(parsed.cases.length, 5400);
  assert.equal(
    new Set(parsed.findings.map((item) => item.id)).size,
    parsed.findings.length
  );
  assert.equal(
    parsed.cases.reduce((sum, item) => sum + item.totalFindings, 0),
    parsed.findings.length
  );
});

test('seeding inserts only missing rows and cannot overwrite existing annotations or labels', async () => {
  const calls = [];
  const sql = async (parts, ...params) => {
    calls.push({ statement: parts.join('?'), params });
    return [{ id: 'inserted' }];
  };
  const dataset = parseCleaned5400Csv(
    header + 'VX-1,train,[BẤT THƯỜNG] Finding,'
  );
  assert.deepEqual(await seedDataset(sql, dataset), {
    casesInserted: 1,
    findingsInserted: 1,
  });
  assert.equal(calls.length, 2);
  for (const call of calls) {
    assert.match(call.statement, /ON CONFLICT .* DO NOTHING/);
    assert.doesNotMatch(call.statement, /DO UPDATE|\bDROP\b|\bDELETE\b/);
  }
  const [payload] = JSON.parse(calls[1].params[0]);
  assert.equal(payload.id, 'VX-1-RF1');
  assert.equal(payload.abnormality_status, 'abnormal');
});

test('legacy schema is rejected before any schema mutation runs', async () => {
  const sql = async (parts) =>
    parts.join('').includes('to_regclass')
      ? [{ cases_table: 'cases', findings_table: 'reference_findings' }]
      : [{ column_name: 'id' }];
  let writes = 0;
  sql.query = async () => {
    writes++;
  };
  await assert.rejects(
    ensureDatasetSchema(sql, 'CREATE TABLE test (id text);'),
    /Legacy database schema/
  );
  assert.equal(writes, 0);
});
