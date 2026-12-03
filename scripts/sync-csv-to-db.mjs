import { loadEnvVar } from './lib/env.mjs';
import { parseCsvRows } from '../src/shared/csv.mjs';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { neon } from '@neondatabase/serverless';

const CLEANED_CSV_PATH = path.join(process.cwd(), 'data', 'ViX-Ray_Cleaned_5400.csv');
const SCHEMA_PATH = path.join(process.cwd(), 'sql', 'schema.sql');

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function mapAbnormalityTag(rawTag) {
  const upper = rawTag.trim().toUpperCase();
  if (upper === 'BẤT THƯỜNG - NGHI NGỜ' || upper.includes('NGHI NGỜ')) {
    return { tag: 'BẤT THƯỜNG - NGHI NGỜ', status: 'suspicious' };
  }
  if (upper === 'BẤT THƯỜNG' || upper.includes('BẤT THƯỜNG')) {
    return { tag: 'BẤT THƯỜNG', status: 'abnormal' };
  }
  if (upper === 'BÌNH THƯỜNG' || upper.includes('BÌNH THƯỜNG')) {
    return { tag: 'BÌNH THƯỜNG', status: 'normal' };
  }
  if (upper === 'CHƯA RÕ' || upper.includes('CHƯA RÕ')) {
    return { tag: 'CHƯA RÕ', status: 'uncertain' };
  }
  return { tag: upper || 'KHÁC', status: 'other' };
}

function parseAtomicLines(rawBlock) {
  if (!rawBlock || !rawBlock.trim()) return [];
  const lines = rawBlock
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const items = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const match = line.match(/^(?:(\d+)\.\s*)?\[([^\]]+)\]\s*(.+)$/);
    if (match) {
      const idx = match[1] ? Number.parseInt(match[1], 10) : i + 1;
      const mapped = mapAbnormalityTag(match[2]);
      items.push({
        index: Number.isFinite(idx) ? idx : i + 1,
        abnormalityTag: mapped.tag,
        abnormalityStatus: mapped.status,
        text: match[3].trim(),
      });
    } else {
      items.push({
        index: i + 1,
        abnormalityTag: 'KHÁC',
        abnormalityStatus: 'other',
        text: line.replace(/^\d+\.\s*/, '').trim(),
      });
    }
  }
  return items;
}

async function ensureSchema(sql) {
  // Upgrade legacy reference_findings if it lacks abnormality_tag or cases table
  const colCheck = await sql`
    SELECT column_name
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'reference_findings' AND column_name = 'abnormality_tag'
  `;
  const hasCasesTable = await sql`
    SELECT to_regclass('public.cases') AS tbl
  `;
  if (colCheck.length === 0 || !hasCasesTable[0]?.tbl) {
    console.log('Upgrading database schema for 5,400 cases + multi-user review...');
    await sql`DROP TABLE IF EXISTS model_inferences CASCADE`;
    await sql`DROP TABLE IF EXISTS finding_reviews CASCADE`;
    await sql`DROP TABLE IF EXISTS reference_findings CASCADE`;
    await sql`DROP TABLE IF EXISTS cases CASCADE`;
  }

  const schemaSql = await fs.readFile(SCHEMA_PATH, 'utf-8');
  const statements = schemaSql
    .split(/;\s*(?:\r?\n|$)/)
    .map((s) => s.trim())
    .filter(Boolean);
  for (const stmt of statements) {
    await sql.query(stmt);
  }
}

async function seedUsers(sql) {
  const users = [
    {
      id: 'user1',
      username: 'user1',
      display_name: 'Bác sĩ 1',
      role: 'reviewer',
      reviewer_slot: 1,
      password: process.env.USER1_PASSWORD || 'bs1@vixray',
    },
    {
      id: 'user2',
      username: 'user2',
      display_name: 'Bác sĩ 2',
      role: 'reviewer',
      reviewer_slot: 2,
      password: process.env.USER2_PASSWORD || 'bs2@vixray',
    },
    {
      id: 'user3',
      username: 'user3',
      display_name: 'Bác sĩ 3',
      role: 'adjudicator',
      reviewer_slot: 3,
      password: process.env.USER3_PASSWORD || 'bs3@vixray',
    },
  ];

  for (const u of users) {
    const hash = hashPassword(u.password);
    await sql`
      INSERT INTO users (id, username, display_name, password_hash, role, reviewer_slot)
      VALUES (${u.id}, ${u.username}, ${u.display_name}, ${hash}, ${u.role}, ${u.reviewer_slot})
      ON CONFLICT (id) DO UPDATE SET
        display_name = EXCLUDED.display_name
    `;
  }
}

async function main() {
  const databaseUrl = await loadEnvVar('DATABASE_URL');
  if (!databaseUrl) {
    throw new Error('DATABASE_URL not found in environment or .env.local');
  }

  const cleanedText = await fs.readFile(CLEANED_CSV_PATH, 'utf-8');
  const rows = parseCsvRows(cleanedText);
  if (rows.length < 2) throw new Error('ViX-Ray_Cleaned_5400.csv contains no rows');

  const headers = rows[0].map((h) => h.trim());
  const idx = (name) => headers.indexOf(name);
  const iImg = idx('image_id');
  const iSplit = idx('split');
  const iRawFinding = idx('Finding gốc');
  const iAtomicFinding = idx('Atomic Finding (có nhãn)');
  const iRawImpression = idx('Impression gốc');
  const iAtomicImpression = idx('Atomic Impression (có nhãn)');

  const caseRecords = [];
  const findingRecords = [];
  const nowIso = new Date().toISOString();

  for (let r = 1; r < rows.length; r++) {
    const cols = rows[r];
    const imageId = (cols[iImg] ?? '').trim();
    if (!imageId) continue;

    const split = (cols[iSplit] ?? 'train').trim() || 'train';
    const rawFindingText = (cols[iRawFinding] ?? '').trim();
    const rawImpressionText = (cols[iRawImpression] ?? '').trim();
    const atomicImpression = parseAtomicLines(cols[iAtomicImpression]);
    const atomicFindings = parseAtomicLines(cols[iAtomicFinding]);

    let abnormalCount = 0;
    let normalCount = 0;
    let suspiciousCount = 0;
    let uncertainCount = 0;
    let firstAbnormal = '';

    for (let fIdx = 0; fIdx < atomicFindings.length; fIdx++) {
      const item = atomicFindings[fIdx];
      const rfLabel = `RF${fIdx + 1}`;
      const findingId = `${imageId}-${rfLabel}`;

      if (item.abnormalityStatus === 'abnormal') {
        abnormalCount++;
        if (!firstAbnormal) firstAbnormal = item.text;
      } else if (item.abnormalityStatus === 'normal') {
        normalCount++;
      } else if (item.abnormalityStatus === 'suspicious') {
        suspiciousCount++;
        if (!firstAbnormal) firstAbnormal = item.text;
      } else if (item.abnormalityStatus === 'uncertain') {
        uncertainCount++;
      }

      findingRecords.push({
        id: findingId,
        image_id: imageId,
        rf_label: rfLabel,
        rf_index: fIdx,
        finding_text: item.text,
        original_finding_text: item.text,
        abnormality_tag: item.abnormalityTag,
        abnormality_status: item.abnormalityStatus,
        boxes: [],
        box_scores: [],
        box_count: 0,
        verification_status: 'pending',
        consensus_status: 'pending',
        doctor_note: '',
        updated_at: nowIso,
      });
    }

    caseRecords.push({
      image_id: imageId,
      split,
      raw_finding_text: rawFindingText,
      raw_impression_text: rawImpressionText,
      atomic_impression: atomicImpression,
      preview_text: firstAbnormal || atomicFindings[0]?.text || rawFindingText,
      total_findings: atomicFindings.length,
      abnormal_findings: abnormalCount,
      normal_findings: normalCount,
      suspicious_findings: suspiciousCount,
      uncertain_findings: uncertainCount,
      total_bboxes: 0,
      verified_findings: 0,
      conflict_findings: 0,
      consensus_status: 'pending',
      updated_at: nowIso,
    });
  }

  console.log(`Parsed ${caseRecords.length} cases and ${findingRecords.length} atomic findings.`);
  const sql = neon(databaseUrl);

  await ensureSchema(sql);
  await seedUsers(sql);
  console.log('Seeded users (user1, user2, user3).');

  const CASE_BATCH = 500;
  for (let i = 0; i < caseRecords.length; i += CASE_BATCH) {
    const batch = caseRecords.slice(i, i + CASE_BATCH);
    const payload = JSON.stringify(batch);
    await sql`
      INSERT INTO cases (
        image_id, split, raw_finding_text, raw_impression_text,
        atomic_impression, preview_text,
        total_findings, abnormal_findings, normal_findings,
        suspicious_findings, uncertain_findings, total_bboxes,
        verified_findings, conflict_findings, consensus_status, updated_at
      )
      SELECT
        x.image_id, x.split, x.raw_finding_text, x.raw_impression_text,
        x.atomic_impression, x.preview_text,
        x.total_findings, x.abnormal_findings, x.normal_findings,
        x.suspicious_findings, x.uncertain_findings, x.total_bboxes,
        x.verified_findings, x.conflict_findings, x.consensus_status, x.updated_at::timestamptz
      FROM jsonb_to_recordset(${payload}::jsonb) AS x(
        image_id text, split text, raw_finding_text text, raw_impression_text text,
        atomic_impression jsonb, preview_text text,
        total_findings int, abnormal_findings int, normal_findings int,
        suspicious_findings int, uncertain_findings int, total_bboxes int,
        verified_findings int, conflict_findings int, consensus_status text, updated_at text
      )
      ON CONFLICT (image_id) DO UPDATE SET
        split = EXCLUDED.split,
        raw_finding_text = EXCLUDED.raw_finding_text,
        raw_impression_text = EXCLUDED.raw_impression_text,
        atomic_impression = EXCLUDED.atomic_impression,
        preview_text = EXCLUDED.preview_text,
        total_findings = EXCLUDED.total_findings,
        abnormal_findings = EXCLUDED.abnormal_findings,
        normal_findings = EXCLUDED.normal_findings,
        suspicious_findings = EXCLUDED.suspicious_findings,
        uncertain_findings = EXCLUDED.uncertain_findings,
        total_bboxes = GREATEST(cases.total_bboxes, EXCLUDED.total_bboxes),
        updated_at = EXCLUDED.updated_at
    `;
    console.log(`Synced cases: ${Math.min(i + CASE_BATCH, caseRecords.length)}/${caseRecords.length}`);
  }

  const FINDING_BATCH = 1000;
  for (let i = 0; i < findingRecords.length; i += FINDING_BATCH) {
    const batch = findingRecords.slice(i, i + FINDING_BATCH);
    const payload = JSON.stringify(batch);
    await sql`
      INSERT INTO reference_findings (
        id, image_id, rf_label, rf_index, finding_text, original_finding_text,
        abnormality_tag, abnormality_status, boxes, box_scores,
        box_count, verification_status, consensus_status,
        doctor_note, updated_at
      )
      SELECT
        x.id, x.image_id, x.rf_label, x.rf_index, x.finding_text, x.original_finding_text,
        x.abnormality_tag, x.abnormality_status, x.boxes, x.box_scores,
        x.box_count, x.verification_status, x.consensus_status,
        x.doctor_note, x.updated_at::timestamptz
      FROM jsonb_to_recordset(${payload}::jsonb) AS x(
        id text, image_id text, rf_label text, rf_index int, finding_text text, original_finding_text text,
        abnormality_tag text, abnormality_status text, boxes jsonb, box_scores jsonb,
        box_count int, verification_status text, consensus_status text,
        doctor_note text, updated_at text
      )
      ON CONFLICT (id) DO UPDATE SET
        image_id = EXCLUDED.image_id,
        rf_label = EXCLUDED.rf_label,
        rf_index = EXCLUDED.rf_index,
        original_finding_text = EXCLUDED.original_finding_text,
        abnormality_tag = EXCLUDED.abnormality_tag,
        abnormality_status = EXCLUDED.abnormality_status,
        boxes = CASE WHEN jsonb_array_length(reference_findings.boxes) > 0 THEN reference_findings.boxes ELSE EXCLUDED.boxes END,
        box_count = CASE WHEN jsonb_array_length(reference_findings.boxes) > 0 THEN reference_findings.box_count ELSE EXCLUDED.box_count END,
        updated_at = EXCLUDED.updated_at
    `;
    if ((i + FINDING_BATCH) % 5000 === 0 || i + FINDING_BATCH >= findingRecords.length) {
      console.log(`Synced findings: ${Math.min(i + FINDING_BATCH, findingRecords.length)}/${findingRecords.length}`);
    }
  }

  const [stats] = await sql`
    SELECT
      (SELECT COUNT(*)::int FROM cases) AS case_cnt,
      (SELECT COUNT(*)::int FROM reference_findings) AS rf_cnt,
      (SELECT COUNT(*)::int FROM users) AS user_cnt,
      (SELECT COALESCE(SUM(total_bboxes), 0)::int FROM cases) AS bbox_cnt,
      (SELECT COUNT(*)::int FROM reference_findings WHERE abnormality_status = 'abnormal') AS abn_cnt,
      (SELECT COUNT(*)::int FROM reference_findings WHERE abnormality_status = 'normal') AS norm_cnt
  `;
  console.log('Database sync completed:', stats);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
