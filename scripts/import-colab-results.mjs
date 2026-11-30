/**
 * Helper script to import Colab predictions (bounding boxes with confidence % and/or
 * 3-model inference outputs) into Neon PostgreSQL.
 *
 * Usage:
 *   node scripts/import-colab-results.mjs path/to/colab_results.json
 *
 * Expected JSON array item schema:
 * {
 *   "image_id": "VX-000001",
 *   "finding_id": "VX-000001-RF1",            // optional; links to reference_findings
 *   "model_name": "model_1",                  // e.g. model_1, model_2, model_3
 *   "model_version": "v1",                    // optional
 *   "run_batch_id": "colab-2026-11-30",       // optional
 *   "predicted_finding": "...",               // optional
 *   "predicted_abnormality": "BẤT THƯỜNG",    // optional
 *   "boxes": [
 *     { "box": [0.12, 0.23, 0.45, 0.56], "confidence": 0.92, "label": "..." }
 *   ],
 *   "apply_to_reference_finding": true        // if true and finding_id is set, updates reference_findings.boxes & box_scores
 * }
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { neon } from '@neondatabase/serverless';

async function loadDatabaseUrl() {
  if (process.env.DATABASE_URL?.trim()) return process.env.DATABASE_URL.trim();
  for (const envFile of ['.env.local', '.env']) {
    try {
      const raw = await fs.readFile(path.join(process.cwd(), envFile), 'utf-8');
      for (const line of raw.split(/\r?\n/)) {
        const match = line.match(/^\s*DATABASE_URL\s*=\s*(.+)\s*$/);
        if (match) return match[1].trim().replace(/^["']|["']$/g, '');
      }
    } catch {
    }
  }
  throw new Error('DATABASE_URL not found');
}

function normalizeBox(raw) {
  const arr = Array.isArray(raw) ? raw : raw?.box;
  if (!Array.isArray(arr) || arr.length < 4) return null;
  const nums = arr.slice(0, 4).map(Number);
  if (nums.some((n) => !Number.isFinite(n))) return null;
  const x1 = Math.max(0, Math.min(1, Math.min(nums[0], nums[2])));
  const y1 = Math.max(0, Math.min(1, Math.min(nums[1], nums[3])));
  const x2 = Math.max(0, Math.min(1, Math.max(nums[0], nums[2])));
  const y2 = Math.max(0, Math.min(1, Math.max(nums[1], nums[3])));
  if (x2 - x1 <= 0.001 || y2 - y1 <= 0.001) return null;
  return [
    Number(x1.toFixed(4)),
    Number(y1.toFixed(4)),
    Number(x2.toFixed(4)),
    Number(y2.toFixed(4)),
  ];
}

function normalizeScore(raw) {
  const v = Array.isArray(raw) && raw.length >= 5 ? raw[4] : raw?.confidence ?? raw?.score ?? null;
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  const clamped = n > 1 && n <= 100 ? n / 100 : n;
  return Math.max(0, Math.min(1, Number(clamped.toFixed(4))));
}

async function main() {
  const inputFile = process.argv[2];
  if (!inputFile) {
    console.error('Usage: node scripts/import-colab-results.mjs <path-to-json>');
    process.exit(1);
  }

  const raw = await fs.readFile(path.resolve(inputFile), 'utf-8');
  const items = JSON.parse(raw);
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Input JSON must be a non-empty array');
  }

  const sql = neon(await loadDatabaseUrl());
  const batchId = `colab-${new Date().toISOString().slice(0, 10)}`;
  const touchedImages = new Set();

  const infPayload = [];
  const rfUpdates = [];

  for (const item of items) {
    const imageId = String(item.image_id || '').trim();
    if (!imageId) continue;
    touchedImages.add(imageId);

    const parsedBoxes = [];
    const plainBoxes = [];
    const scores = [];

    for (const b of Array.isArray(item.boxes) ? item.boxes : []) {
      const box = normalizeBox(b);
      if (!box) continue;
      const confidence = normalizeScore(b);
      plainBoxes.push(box);
      scores.push(confidence);
      parsedBoxes.push({
        box,
        confidence,
        label: b?.label ? String(b.label) : undefined,
      });
    }

    infPayload.push({
      image_id: imageId,
      finding_id: item.finding_id ? String(item.finding_id).trim() : null,
      run_batch_id: String(item.run_batch_id || batchId),
      model_name: String(item.model_name || 'colab_detector'),
      model_version: String(item.model_version || ''),
      predicted_finding: String(item.predicted_finding || ''),
      predicted_abnormality: String(item.predicted_abnormality || ''),
      predicted_boxes: parsedBoxes,
    });

    if (item.apply_to_reference_finding && item.finding_id) {
      rfUpdates.push({
        id: String(item.finding_id).trim(),
        boxes: plainBoxes,
        box_scores: scores,
        box_count: plainBoxes.length,
      });
    }
  }

  const CHUNK = 500;
  for (let i = 0; i < infPayload.length; i += CHUNK) {
    const payload = JSON.stringify(infPayload.slice(i, i + CHUNK));
    await sql`
      INSERT INTO model_inferences (
        image_id, finding_id, run_batch_id, model_name, model_version,
        predicted_finding, predicted_abnormality, predicted_boxes
      )
      SELECT
        x.image_id, x.finding_id, x.run_batch_id, x.model_name, x.model_version,
        x.predicted_finding, x.predicted_abnormality, x.predicted_boxes
      FROM jsonb_to_recordset(${payload}::jsonb) AS x(
        image_id text, finding_id text, run_batch_id text, model_name text, model_version text,
        predicted_finding text, predicted_abnormality text, predicted_boxes jsonb
      )
    `;
  }

  for (let i = 0; i < rfUpdates.length; i += CHUNK) {
    const payload = JSON.stringify(rfUpdates.slice(i, i + CHUNK));
    await sql`
      UPDATE reference_findings rf
      SET
        boxes = x.boxes,
        box_scores = x.box_scores,
        original_boxes = CASE WHEN jsonb_array_length(rf.original_boxes) = 0 THEN x.boxes ELSE rf.original_boxes END,
        box_count = x.box_count,
        csv_status = CASE WHEN x.box_count > 0 THEN 'Pre-annotated' ELSE rf.csv_status END,
        updated_at = NOW()
      FROM jsonb_to_recordset(${payload}::jsonb) AS x(
        id text, boxes jsonb, box_scores jsonb, box_count int
      )
      WHERE rf.id = x.id
    `;
  }

  const imgArray = Array.from(touchedImages);
  if (imgArray.length > 0) {
    await sql`
      UPDATE cases c
      SET
        total_bboxes = COALESCE(agg.sum_boxes, 0),
        updated_at = NOW()
      FROM (
        SELECT image_id, SUM(box_count)::int AS sum_boxes
        FROM reference_findings
        WHERE image_id = ANY(${imgArray}::text[])
        GROUP BY image_id
      ) agg
      WHERE c.image_id = agg.image_id
    `;
  }

  console.log(
    `Imported ${infPayload.length} model inference records and updated ${rfUpdates.length} reference findings across ${imgArray.length} cases.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
