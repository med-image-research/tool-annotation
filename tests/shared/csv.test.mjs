import assert from 'node:assert/strict';
import test from 'node:test';
import { getCsvImageIds, parseCsvRows } from '../../src/shared/csv.mjs';

test('CSV parsing preserves multiline quoted cells, escaped quotes and BOM', () => {
  const csv =
    '\uFEFFimage_id,split,report\r\nVX-1,train,"first\nsecond, ""quoted"""\r\nVX-2,test,plain';
  assert.deepEqual(parseCsvRows(csv), [
    ['image_id', 'split', 'report'],
    ['VX-1', 'train', 'first\nsecond, "quoted"'],
    ['VX-2', 'test', 'plain'],
  ]);
  assert.deepEqual(getCsvImageIds(csv), ['VX-1', 'VX-2']);
});

test('image IDs are selected by header and deduplicated independently of column order', () => {
  assert.deepEqual(
    getCsvImageIds('split,image_id\ntrain,VX-1\ntest,VX-1\ntest,VX-2'),
    ['VX-1', 'VX-2']
  );
  assert.throws(
    () => getCsvImageIds('split,report\ntrain,text'),
    /image_id column/
  );
  assert.throws(
    () => getCsvImageIds('image_id\n../outside'),
    /Invalid CSV image_id/
  );
});
