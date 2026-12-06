import { normalizeBox, normalizeBoxScore } from '../../src/shared/bounding-box.mjs';

function normalizeFindingId(rawId) {
  if (!rawId) return null;
  const trimmed = String(rawId).trim();
  const match = /^(.+)-F0*([1-9]\d*)$/.exec(trimmed);
  return match ? `${match[1]}-RF${match[2]}` : trimmed;
}

function normText(s) {
  return String(s ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function parseInferenceRuns(rawText, options = {}) {
  const modelFilter = options.modelName ? String(options.modelName).trim() : null;
  const lines = rawText.replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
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
      run_batch_id: String(obj.runBatchId ?? obj.run_batch_id ?? ''),
      model_name: modelName,
      model_version: String(obj.modelVersion ?? obj.model_version ?? ''),
      configuration: cfg,
      environment: env,
    });
  }
  return [...runs.values()];
}

export function prepareColabResults(items, rfRows, defaultBatchId, options = {}) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Input JSON must be a non-empty array');
  }
  const modelFilter = options.modelName ? String(options.modelName).trim() : null;
  const rfById = new Map();
  const rfByImageText = new Map();
  for (const r of rfRows) {
    rfById.set(r.id, r);
    for (const candidateText of [r.original_finding_text, r.finding_text]) {
      const k = `${r.image_id}||${normText(candidateText)}`;
      if (candidateText && !rfByImageText.has(k)) {
        rfByImageText.set(k, r.id);
      }
    }
  }

  const dedupedByKey = new Map();
  const batchModelPairs = new Map();
  let matchedByIdAndText = 0;
  let remappedByText = 0;
  let unmatchedCount = 0;
  let duplicateInFile = 0;

  for (const item of items) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error('Each inference result must be an object');
    }
    const modelName = String(item.modelName ?? item.model_name ?? 'colab_detector');
    if (modelFilter && modelName !== modelFilter) continue;

    const imageId = String(item.imageId ?? item.image_id ?? '').trim();
    if (!imageId) continue;

    const candidateId = normalizeFindingId(item.findingId ?? item.finding_id);
    const findingVi = normText(item.findingVi ?? item.finding_vi);
    let resolvedFindingId = null;

    if (candidateId && rfById.has(candidateId)) {
      const rf = rfById.get(candidateId);
      const dbOrig = normText(rf.original_finding_text);
      const dbCurr = normText(rf.finding_text);
      if (rf.image_id === imageId && (!findingVi || findingVi === dbOrig || findingVi === dbCurr)) {
        resolvedFindingId = candidateId;
        matchedByIdAndText++;
      } else if (rfByImageText.has(`${imageId}||${findingVi}`)) {
        resolvedFindingId = rfByImageText.get(`${imageId}||${findingVi}`);
        remappedByText++;
      } else {
        unmatchedCount++;
      }
    } else if (findingVi && rfByImageText.has(`${imageId}||${findingVi}`)) {
      resolvedFindingId = rfByImageText.get(`${imageId}||${findingVi}`);
      remappedByText++;
    } else if (!candidateId) {
      resolvedFindingId = null;
    } else {
      unmatchedCount++;
    }

    if (!resolvedFindingId && candidateId) continue;

    const runBatchId = String(item.runBatchId ?? item.run_batch_id ?? defaultBatchId);
    const modelVersion = String(item.modelVersion ?? item.model_version ?? '');
    const rawRunId = item.runId ?? item.run_id;
    const predictedFinding = String(
      item.predictedFinding ?? item.predicted_finding ?? item.findingEn ?? item.findingVi ?? ''
    );
    const rawBoxList = Array.isArray(item.predictedBoxes)
      ? item.predictedBoxes
      : Array.isArray(item.boxes)
        ? item.boxes
        : [];

    const parsedBoxes = [];
    for (const b of rawBoxList) {
      const box = normalizeBox(b);
      if (!box) continue;
      parsedBoxes.push({
        box,
        confidence: normalizeBoxScore(b),
        label: b?.label ? String(b.label) : undefined,
      });
    }

    const latencyMsRaw = item.latencyMs ?? item.latency_ms;
    const latencyMs =
      typeof latencyMsRaw === 'number' && Number.isFinite(latencyMsRaw)
        ? Math.round(latencyMsRaw)
        : null;

    batchModelPairs.set(JSON.stringify([runBatchId, modelName]), {
      run_batch_id: runBatchId,
      model_name: modelName,
    });

    const dedupeKey = JSON.stringify([runBatchId, modelName, imageId, resolvedFindingId]);
    if (dedupedByKey.has(dedupeKey)) duplicateInFile++;

    dedupedByKey.set(dedupeKey, {
      run_id: rawRunId ? String(rawRunId).trim() : null,
      image_id: imageId,
      finding_id: resolvedFindingId,
      run_batch_id: runBatchId,
      model_name: modelName,
      model_version: modelVersion,
      predicted_finding: predictedFinding,
      predicted_boxes: parsedBoxes,
      latency_ms: latencyMs,
      raw_output:
        item.rawOutput !== undefined
          ? {
              output: item.rawOutput,
              confidenceMethod: item.confidenceMethod ?? null,
              findingEn: item.findingEn ?? null,
            }
          : null,
      is_selected: Boolean(item.isSelected ?? item.is_selected ?? false),
    });
  }

  return {
    rows: [...dedupedByKey.values()],
    batchModelPairs: [...batchModelPairs.values()],
    stats: { matchedByIdAndText, remappedByText, unmatchedSkipped: unmatchedCount, duplicateInFile },
  };
}
