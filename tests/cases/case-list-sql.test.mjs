import assert from 'node:assert/strict';
import test from 'node:test';
import { drizzle } from 'drizzle-orm/neon-http';
import { createSourceLoader } from '../helpers/load-source.mjs';

const load = createSourceLoader();
const { cases } = load('db/schema.ts');
const { caseAiBoxCountSql, caseManualFindingCountSql } = load(
  'server/cases/persistence/cases.filters.ts'
);
const db = drizzle.mock();

test('per-case counts remain correlated to the outer case when composed into a select', () => {
  const { sql, params } = db
    .select({
      imageId: cases.imageId,
      aiBboxes: caseAiBoxCountSql('MedGrounder'),
      manualFindings: caseManualFindingCountSql('MedGrounder'),
    })
    .from(cases)
    .toSQL();
  assert.match(sql, /mi\.image_id = cases\.image_id/);
  assert.match(sql, /reference_findings\.image_id = cases\.image_id/);
  assert.match(sql, /mi\.finding_id = reference_findings.id/);
  assert.deepEqual(params, ['MedGrounder', 'MedGrounder']);
});

test('disabling model boxes avoids AI counts and checks only missing doctor boxes', () => {
  const { sql, params } = db
    .select({
      aiBboxes: caseAiBoxCountSql('off'),
      manualFindings: caseManualFindingCountSql('off'),
    })
    .from(cases)
    .toSQL();
  assert.doesNotMatch(sql, /model_inferences/);
  assert.match(sql, /reference_findings.box_count = 0/);
  assert.deepEqual(params, []);
});

test('adjudication queue requires a committed reviewer opinion on an unresolved finding', () => {
  const { buildCasesWhereClause } = load(
    'server/cases/persistence/cases.filters.ts'
  );
  const query = db
    .select()
    .from(cases)
    .where(buildCasesWhereClause('reviewable', 'all', '', 'both'))
    .toSQL();
  assert.match(query.sql, /rf.image_id = cases.image_id/);
  assert.match(query.sql, /rf.consensus_status <> 'resolved'/);
  assert.match(query.sql, /fr.decision IN \('approved', 'rejected'\)/);
  assert.match(query.sql, /u.role = 'reviewer'/);
  assert.match(query.sql, /NOT fr.is_final_resolution/);
  const finished = db
    .select()
    .from(cases)
    .where(buildCasesWhereClause('adjudicated', 'all', '', 'both'))
    .toSQL();
  assert.deepEqual(finished.params, ['resolved']);

  const searched = db
    .select()
    .from(cases)
    .where(buildCasesWhereClause('all', 'all', '10%_test', 'both'))
    .toSQL();
  assert.deepEqual(searched.params, [
    '%10\\%\\_test%',
    '%10\\%\\_test%',
    '%10\\%\\_test%',
  ]);
});
