import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
import { PgDialect } from 'drizzle-orm/pg-core';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createSourceLoader } from '../helpers/load-source.mjs';
import { finding, reviewer, xrayCase } from '../fixtures/reviews.mjs';

const load = createSourceLoader();
const { reviewerCasesQuery } = load(
  'server/cases/persistence/reviewer-cases.repository.ts'
);
const { deriveViewerCaseSummary } = load('domain/cases/viewer-summary.ts');
const { applyFindingPatch } = load('domain/findings/finding-updates.ts');
const { CaseListItem } = load('components/sidebar/CaseListItem.tsx');
const { CaseSidebar } = load('components/sidebar/CaseSidebar.tsx');

test('reviewer list isolates snapshots before aggregation and paginates in the database', () => {
  const dialect = new PgDialect();
  const query = dialect.sqlToQuery(
    reviewerCasesQuery({
      userId: 'doctor-a',
      page: 2,
      limit: 120,
      filter: 'in_progress',
      split: 'train',
      q: '10%_test',
    })
  );
  assert.match(
    query.sql,
    /LEFT JOIN finding_reviews r ON r.finding_id = rf.id AND r.user_id = \$1/
  );
  assert.match(query.sql, /r\.boxes_snapshot/);
  assert.doesNotMatch(query.sql, /c\.verified_findings|rf\.boxes\b/);
  assert.match(query.sql, /s\.consensus_status = 'in_progress'/);
  assert.match(query.sql, /LIMIT \$\d+ OFFSET \$\d+/);
  assert.equal(query.params[0], 'doctor-a');
  assert.ok(query.params.includes('%10\\%\\_test%'));
  assert.ok(query.params.includes(120));
});

test('sidebar labels drawn drafts as in progress and displays doctor boxes independently of AI', () => {
  const f = applyFindingPatch(
    finding(),
    { boxes: [[0.1, 0.1, 0.5, 0.5]] },
    reviewer,
    'now'
  );
  const summary = deriveViewerCaseSummary(xrayCase([f]), reviewer);
  const html = renderToStaticMarkup(
    createElement(CaseListItem, {
      caseItem: { ...summary, aiBboxes: 999 },
      active: true,
      onSelect() {},
    })
  );
  const text = html.replace(/<[^>]*>/g, '');
  assert.match(text, /Đang làm/);
  assert.match(text, /0\/1 đã đánh giá/);
  assert.match(text, /1 khung bác sĩ/);
  assert.doesNotMatch(text, /Hoàn tất|999/);
});

test('AI totals count model predictions even before a doctor creates any reviews', () => {
  const dialect = new PgDialect();
  const params = {
    userId: 'new-doctor',
    page: 1,
    limit: 120,
    filter: 'all',
    split: 'all',
    q: '',
  };
  for (const modelFilter of ['both', 'CURE', 'off']) {
    const query = dialect.sqlToQuery(
      reviewerCasesQuery({ ...params, modelFilter })
    );
    assert.match(query.sql, /SUM\(jsonb_array_length\(predicted_boxes\)\)/);
    assert.doesNotMatch(query.sql, /'aiBboxes', 0/);
    if (modelFilter === 'CURE') assert.ok(query.params.includes('CURE'));
    if (modelFilter === 'off')
      assert.match(query.sql, /FROM model_inferences WHERE FALSE/);
  }
});

test('sidebar search keeps one custom clear button and suppresses the native WebKit search clear button', async () => {
  const baseProps = {
    width: 395,
    currentUser: reviewer,
    cases: [],
    totalMatched: 0,
    page: 1,
    limit: 120,
    selectedImageId: null,
    filter: 'all',
    loadingList: false,
    listError: false,
    onRetryList() {},
    onFilterChange() {},
    onSearchChange() {},
    onPageChange() {},
    onSelectCase() {},
  };

  const emptyHtml = renderToStaticMarkup(
    createElement(CaseSidebar, { ...baseProps, searchQuery: '' })
  );
  assert.equal((emptyHtml.match(/aria-label="Xóa tìm kiếm"/g) ?? []).length, 0);

  const populatedHtml = renderToStaticMarkup(
    createElement(CaseSidebar, { ...baseProps, searchQuery: 'VX-000001' })
  );
  assert.equal(
    (populatedHtml.match(/aria-label="Xóa tìm kiếm"/g) ?? []).length,
    1
  );
  assert.match(populatedHtml, /type="search"/);
  assert.match(populatedHtml, /autoCorrect="off"|autocorrect="off"/);
  assert.match(populatedHtml, /enterKeyHint="search"|enterkeyhint="search"/);

  const css = await fs.readFile(
    new URL('../../src/app/globals.css', import.meta.url),
    'utf8'
  );
  assert.match(
    css,
    /input\[type='search'\]::-webkit-search-cancel-button[\s\S]*display:\s*none/
  );
});
