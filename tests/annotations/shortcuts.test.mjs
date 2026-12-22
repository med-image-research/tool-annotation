import assert from 'node:assert/strict';
import test from 'node:test';
import { createSourceLoader } from '../helpers/load-source.mjs';

const loadSource = createSourceLoader();
const { getCoreHintShortcuts, getVisibleShortcutGroups } = loadSource(
  'lib/canvas/shortcuts.ts'
);

test('reviewer shortcuts include write actions and core hint loop', () => {
  const groups = getVisibleShortcutGroups(false);
  const allIds = groups.flatMap((g) => g.items.map((item) => item.id));
  assert.ok(allIds.includes('draw'));
  assert.ok(allIds.includes('verify-case'));
  assert.ok(allIds.includes('approve-finding'));
  assert.ok(allIds.includes('delete'));

  const coreIds = getCoreHintShortcuts(false).map((item) => item.id);
  assert.deepEqual(coreIds, [
    'select',
    'draw',
    'finding-nav',
    'case-nav',
    'verify-case',
  ]);
});

test('readOnly shortcuts hide write actions and adjust labels', () => {
  const groups = getVisibleShortcutGroups(true);
  const items = groups.flatMap((g) => g.items);
  const ids = items.map((item) => item.id);

  assert.ok(!ids.includes('draw'));
  assert.ok(!ids.includes('history'));
  assert.ok(!ids.includes('delete'));
  assert.ok(!ids.includes('approve-finding'));
  assert.ok(!ids.includes('verify-case'));
  assert.equal(items.find((item) => item.id === 'select')?.desc, 'Chọn khung');
  assert.equal(items.find((item) => item.id === 'esc')?.desc, 'Bỏ chọn khung');

  const coreIds = getCoreHintShortcuts(true).map((item) => item.id);
  assert.deepEqual(coreIds, ['select', 'finding-nav', 'case-nav']);
});
