import {
  normalizeBox,
  normalizeBoxScore,
} from '../../src/shared/bounding-box.mjs';

const AMBIGUOUS_FINDING_ID = Symbol('ambiguous_finding_id');

/** Convert legacy `-F001` IDs to canonical `-RF1` finding IDs. */
export function normalizeFindingId(rawId) {
  if (!rawId) return null;
  const trimmed = String(rawId).trim();
  if (!trimmed) return null;
  const match = /^(.+)-F0*([1-9]\d*)$/.exec(trimmed);
  return match ? `${match[1]}-RF${match[2]}` : trimmed;
}

function normText(value) {
  return String(value ?? '')
    .normalize('NFC')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function indexReferenceFindings(rfRows) {
  const rfById = new Map();
  const rfByImageText = new Map();

  for (const row of rfRows) {
    rfById.set(row.id, row);
    for (const candidateText of [row.original_finding_text, row.finding_text]) {
      const normalized = normText(candidateText);
      if (!normalized) continue;
      const key = `${row.image_id}||${normalized}`;
      const existing = rfByImageText.get(key);
      if (existing === undefined) {
        rfByImageText.set(key, row.id);
      } else if (existing !== row.id) {
        // Avoid guessing when multiple findings in the same image share text.
        rfByImageText.set(key, AMBIGUOUS_FINDING_ID);
      }
    }
  }

  return {
    rfById,
    resolveByText(imageId, findingVi) {
      if (!findingVi) return null;
      const matched = rfByImageText.get(`${imageId}||${findingVi}`);
      return typeof matched === 'string' ? matched : null;
    },
  };
}

function resolveFindingTarget(
  candidateId,
  imageId,
  findingVi,
  rfById,
  resolveByText
) {
  if (candidateId && rfById.has(candidateId)) {
    const rf = rfById.get(candidateId);
    const dbOrig = normText(rf.original_finding_text);
    const dbCurr = normText(rf.finding_text);
    if (
      rf.image_id === imageId &&
      (!findingVi || findingVi === dbOrig || findingVi === dbCurr)
    ) {
      return { findingId: candidateId, mode: 'id' };
    }
  }

  const remapped = resolveByText(imageId, findingVi);
  if (remapped) return { findingId: remapped, mode: 'text' };
  if (!candidateId) return { findingId: null, mode: 'optional' };
  return { findingId: null, mode: 'unmatched' };
}

function parsePredictedBoxes(rawBoxList) {
  const boxes = [];
  const seenBoxes = new Set();
  let duplicateCount = 0;

  for (const rawBox of rawBoxList) {
    const box = normalizeBox(rawBox);
    if (!box) continue;
    const boxKey = box.join(',');
    if (seenBoxes.has(boxKey)) {
      // Keep the first occurrence because autoregressive repetitions inflate later scores.
      duplicateCount++;
      continue;
    }
    seenBoxes.add(boxKey);
    boxes.push({
      box,
      confidence: normalizeBoxScore(rawBox),
      label: rawBox?.label ? String(rawBox.label) : undefined,
    });
  }

  return { boxes, duplicateCount };
}

/** Parse JSONL run metadata lines and deduplicate by `run_id`. */
export function parseInferenceRuns(rawText, options = {}) {
  const modelFilter = options.modelName
    ? String(options.modelName).trim()
    : null;
  const lines = rawText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const runs = new Map();

  for (const line of lines) {
    const obj = JSON.parse(line);
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
      throw new Error('Each inference run must be an object');
    }
    const runId = String(obj.runId ?? obj.run_id ?? '').trim();
    const modelName = String(obj.modelName ?? obj.model_name ?? '').trim();
    if (!runId || !modelName) continue;
    if (modelFilter && modelName !== modelFilter) continue;
    const cfg = obj.configuration ?? obj.config ?? null;
    const env = obj.environment ?? obj.env ?? cfg?.environment ?? null;
    runs.set(runId, {
      run_id: runId,
      run_batch_id: String(obj.runBatchId ?? obj.run_batch_id ?? '').trim(),
      model_name: modelName,
      model_version: String(
        obj.modelVersion ?? obj.model_version ?? ''
      ).trim(),
      configuration: cfg,
      environment: env,
    });
  }

  return [...runs.values()];
}

/** Validate, map, and deduplicate staging model inference rows against DB findings. */
export function prepareInferenceResults(
  items,
  rfRows,
  defaultBatchId = '',
  options = {}
) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Input JSON must be a non-empty array');
  }
  const modelFilter = options.modelName
    ? String(options.modelName).trim()
    : null;
  const { rfById, resolveByText } = indexReferenceFindings(rfRows);

  const dedupedByKey = new Map();
  const batchModelPairs = new Map();
  let matchedByIdAndText = 0;
  let remappedByText = 0;
  let unmatchedSkipped = 0;
  let duplicateInFile = 0;
  let duplicateBoxesInRow = 0;

  for (const item of items) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error('Each inference result must be an object');
    }
    const modelName = String(
      item.modelName ?? item.model_name ?? modelFilter ?? ''
    ).trim();
    if (!modelName) {
      throw new Error('Each inference result requires a modelName');
    }
    if (modelFilter && modelName !== modelFilter) continue;

    const imageId = String(item.imageId ?? item.image_id ?? '').trim();
    if (!imageId) continue;

    const candidateId = normalizeFindingId(item.findingId ?? item.finding_id);
    const findingVi = normText(item.findingVi ?? item.finding_vi);
    const { findingId: resolvedFindingId, mode } = resolveFindingTarget(
      candidateId,
      imageId,
      findingVi,
      rfById,
      resolveByText
    );

    if (mode === 'unmatched') {
      unmatchedSkipped++;
      continue;
    }
    if (
      resolvedFindingId &&
      rfById.get(resolvedFindingId)?.abnormality_status === 'normal'
    ) {
      unmatchedSkipped++;
      continue;
    }
    if (mode === 'id') matchedByIdAndText++;
    else if (mode === 'text') remappedByText++;

    const runBatchId = String(
      item.runBatchId ?? item.run_batch_id ?? defaultBatchId
    ).trim();
    const rawBoxList = Array.isArray(item.predictedBoxes)
      ? item.predictedBoxes
      : Array.isArray(item.boxes)
        ? item.boxes
        : [];
    const { boxes, duplicateCount } = parsePredictedBoxes(rawBoxList);
    duplicateBoxesInRow += duplicateCount;

    batchModelPairs.set(JSON.stringify([runBatchId, modelName]), {
      run_batch_id: runBatchId,
      model_name: modelName,
    });

    const dedupeKey = JSON.stringify([modelName, imageId, resolvedFindingId]);
    if (dedupedByKey.has(dedupeKey)) duplicateInFile++;

    const rawRunId = item.runId ?? item.run_id;
    dedupedByKey.set(dedupeKey, {
      run_id: rawRunId ? String(rawRunId).trim() : null,
      image_id: imageId,
      finding_id: resolvedFindingId,
      run_batch_id: runBatchId,
      model_name: modelName,
      model_version: String(
        item.modelVersion ?? item.model_version ?? ''
      ).trim(),
      predicted_finding: String(
        item.predictedFinding ??
          item.predicted_finding ??
          item.findingEn ??
          item.findingVi ??
          ''
      ).trim(),
      predicted_boxes: boxes,
      is_selected: Boolean(item.isSelected ?? item.is_selected ?? false),
    });
  }

  return {
    rows: [...dedupedByKey.values()],
    batchModelPairs: [...batchModelPairs.values()],
    stats: {
      matchedByIdAndText,
      remappedByText,
      unmatchedSkipped,
      duplicateInFile,
      duplicateBoxesInRow,
    },
  };
}
