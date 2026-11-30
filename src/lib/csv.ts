import type {
  AbnormalityStatus,
  AtomicImpressionItem,
  BoundingBox,
  ReferenceFinding,
} from './types';

export function parseCsvRows(content: string): string[][] {
  const text = content.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

export function normalizeBox(raw: unknown): BoundingBox | null {
  const arr =
    Array.isArray(raw)
      ? raw
      : raw && typeof raw === 'object' && 'box' in raw && Array.isArray((raw as { box: unknown }).box)
        ? (raw as { box: unknown[] }).box
        : null;
  if (!arr || (arr.length !== 4 && arr.length !== 5)) return null;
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

export function normalizeBoxScore(raw: unknown): number | null {
  let val: unknown = null;
  if (Array.isArray(raw) && raw.length >= 5) {
    val = raw[4];
  } else if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    val = obj.confidence ?? obj.score ?? obj.prob ?? null;
  } else if (typeof raw === 'number') {
    val = raw;
  }
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  if (!Number.isFinite(n)) return null;
  const clamped = n > 1 && n <= 100 ? n / 100 : n;
  return Math.max(0, Math.min(1, Number(clamped.toFixed(4))));
}

export function parseBoxesField(raw: string | undefined): {
  boxes: BoundingBox[];
  boxScores: (number | null)[];
} {
  if (!raw || !raw.trim()) return { boxes: [], boxScores: [] };
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return { boxes: [], boxScores: [] };
    const boxes: BoundingBox[] = [];
    const boxScores: (number | null)[] = [];
    for (const item of parsed) {
      const box = normalizeBox(item);
      if (!box) continue;
      boxes.push(box);
      boxScores.push(normalizeBoxScore(item));
    }
    return { boxes, boxScores };
  } catch {
    return { boxes: [], boxScores: [] };
  }
}

export function mapAbnormalityTag(rawTag: string): {
  tag: string;
  status: AbnormalityStatus;
} {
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

export function parseAtomicLines(
  rawBlock: string | undefined
): Array<{
  index: number;
  abnormalityTag: string;
  abnormalityStatus: AbnormalityStatus;
  text: string;
}> {
  if (!rawBlock || !rawBlock.trim()) return [];
  const lines = rawBlock
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const items: Array<{
    index: number;
    abnormalityTag: string;
    abnormalityStatus: AbnormalityStatus;
    text: string;
  }> = [];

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
      const cleanText = line.replace(/^\d+\.\s*/, '').trim();
      items.push({
        index: i + 1,
        abnormalityTag: 'KHÁC',
        abnormalityStatus: 'other',
        text: cleanText,
      });
    }
  }

  return items;
}

export interface PreAnnotatedSeedItem {
  imageId: string;
  imageUrl: string;
  findingText: string;
  boxes: BoundingBox[];
  boxScores: (number | null)[];
  impressionRelevancePrior: 'yes' | 'no';
}

export function parsePreAnnotatedBoxesLookup(
  csvText: string
): Map<string, PreAnnotatedSeedItem[]> {
  const rows = parseCsvRows(csvText);
  const map = new Map<string, PreAnnotatedSeedItem[]>();
  if (rows.length < 2) return map;

  const headers = rows[0].map((h) => h.trim());
  const idx = (name: string) => headers.indexOf(name);
  const iImg = idx('image_id');
  const iUrl = idx('image_url');
  const iText = idx('finding_text');
  const iBoxes = idx('boxes');
  const iPrior = idx('impression_relevance_prior');

  for (let r = 1; r < rows.length; r++) {
    const cols = rows[r];
    const imageId = (cols[iImg] ?? '').trim();
    const findingText = (cols[iText] ?? '').trim();
    if (!imageId || !findingText) continue;
    const { boxes, boxScores } = parseBoxesField(cols[iBoxes]);
    const item: PreAnnotatedSeedItem = {
      imageId,
      imageUrl: (cols[iUrl] ?? '').trim(),
      findingText,
      boxes,
      boxScores,
      impressionRelevancePrior:
        (cols[iPrior] ?? '').trim().toLowerCase() === 'no' ? 'no' : 'yes',
    };
    const arr = map.get(imageId) ?? [];
    arr.push(item);
    map.set(imageId, arr);
  }
  return map;
}

function normalizeViText(s: string): string {
  return s
    .toLowerCase()
    .replace(/[.,;:!?()[\]"'-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenSimilarity(a: string, b: string): number {
  const ta = new Set(normalizeViText(a).split(' ').filter(Boolean));
  const tb = new Set(normalizeViText(b).split(' ').filter(Boolean));
  if (ta.size === 0 || tb.size === 0) return 0;
  let inter = 0;
  for (const t of ta) if (tb.has(t)) inter++;
  return inter / (ta.size + tb.size - inter);
}

export interface CleanedCaseSeed {
  imageId: string;
  split: string;
  imageUrl: string;
  rawFindingText: string;
  rawImpressionText: string;
  atomicImpression: AtomicImpressionItem[];
  findingStats: string;
  impressionStats: string;
  previewText: string;
  totalFindings: number;
  abnormalFindings: number;
  normalFindings: number;
  suspiciousFindings: number;
  uncertainFindings: number;
  manualFindings: number;
  totalBboxes: number;
  verifiedFindings: number;
  conflictFindings: number;
  consensusStatus: 'pending';
}

export function parseCleaned5400Csv(
  cleanedCsvText: string,
  preAnnotatedCsvText?: string
): {
  cases: CleanedCaseSeed[];
  findings: ReferenceFinding[];
} {
  const rows = parseCsvRows(cleanedCsvText);
  if (rows.length < 2) return { cases: [], findings: [] };

  const headers = rows[0].map((h) => h.trim());
  const idx = (name: string) => headers.indexOf(name);

  const iImg = idx('image_id');
  const iSplit = idx('split');
  const iRawFinding = idx('Finding gốc');
  const iAtomicFinding = idx('Atomic Finding (có nhãn)');
  const iRawImpression = idx('Impression gốc');
  const iAtomicImpression = idx('Atomic Impression (có nhãn)');
  const iStatFinding = idx('Thống kê Finding');
  const iStatImpression = idx('Thống kê Impression');

  const preLookup = preAnnotatedCsvText
    ? parsePreAnnotatedBoxesLookup(preAnnotatedCsvText)
    : new Map<string, PreAnnotatedSeedItem[]>();

  const cases: CleanedCaseSeed[] = [];
  const findings: ReferenceFinding[] = [];
  const nowIso = new Date().toISOString();

  for (let r = 1; r < rows.length; r++) {
    const cols = rows[r];
    const imageId = (cols[iImg] ?? '').trim();
    if (!imageId) continue;

    const split = (cols[iSplit] ?? 'train').trim() || 'train';
    const rawFindingText = (cols[iRawFinding] ?? '').trim();
    const rawImpressionText = (cols[iAtomicImpression >= 0 ? iRawImpression : -1] ?? '').trim();
    const atomicImpression = parseAtomicLines(cols[iAtomicImpression]).map((item) => ({
      index: item.index,
      abnormalityTag: item.abnormalityTag,
      abnormalityStatus: item.abnormalityStatus,
      text: item.text,
    }));
    const atomicFindings = parseAtomicLines(cols[iAtomicFinding]);

    const preItems = [...(preLookup.get(imageId) ?? [])];
    const imageUrl = preItems[0]?.imageUrl ?? '';

    let abnormalCount = 0;
    let normalCount = 0;
    let suspiciousCount = 0;
    let uncertainCount = 0;
    let manualCount = 0;
    let totalBboxes = 0;
    let firstAbnormalText = '';

    const matchedPreIndices = new Set<number>();

    for (let fIdx = 0; fIdx < atomicFindings.length; fIdx++) {
      const item = atomicFindings[fIdx];
      const rfNum = fIdx + 1;
      const rfLabel = `RF${rfNum}`;
      const findingId = `${imageId}-${rfLabel}`;

      if (item.abnormalityStatus === 'abnormal') {
        abnormalCount++;
        if (!firstAbnormalText) firstAbnormalText = item.text;
      } else if (item.abnormalityStatus === 'normal') {
        normalCount++;
      } else if (item.abnormalityStatus === 'suspicious') {
        suspiciousCount++;
        if (!firstAbnormalText) firstAbnormalText = item.text;
      } else if (item.abnormalityStatus === 'uncertain') {
        uncertainCount++;
      }

      let matchedBoxes: BoundingBox[] = [];
      let matchedScores: (number | null)[] = [];
      let prior: 'yes' | 'no' = 'yes';

      if (preItems.length > 0 && item.abnormalityStatus !== 'normal') {
        let bestPreIdx = -1;
        let bestScore = 0;
        const normItem = normalizeViText(item.text);

        for (let pIdx = 0; pIdx < preItems.length; pIdx++) {
          if (matchedPreIndices.has(pIdx)) continue;
          const normPre = normalizeViText(preItems[pIdx].findingText);
          if (normItem === normPre || normItem.includes(normPre) || normPre.includes(normItem)) {
            bestPreIdx = pIdx;
            bestScore = 1;
            break;
          }
          const sim = tokenSimilarity(item.text, preItems[pIdx].findingText);
          if (sim > bestScore && sim >= 0.45) {
            bestScore = sim;
            bestPreIdx = pIdx;
          }
        }

        if (bestPreIdx >= 0) {
          matchedPreIndices.add(bestPreIdx);
          const pre = preItems[bestPreIdx];
          matchedBoxes = pre.boxes.map((b) => [...b] as BoundingBox);
          matchedScores = [...pre.boxScores];
          prior = pre.impressionRelevancePrior;
        }
      }

      totalBboxes += matchedBoxes.length;
      if (matchedBoxes.length === 0) manualCount++;

      findings.push({
        id: findingId,
        imageId,
        rfLabel,
        rfIndex: fIdx,
        imageUrl,
        findingText: item.text,
        originalFindingText: item.text,
        abnormalityTag: item.abnormalityTag,
        abnormalityStatus: item.abnormalityStatus,
        csvStatus: matchedBoxes.length > 0 ? 'Pre-annotated' : 'Pending',
        boxes: matchedBoxes,
        boxScores: matchedScores,
        originalBoxes: matchedBoxes.map((b) => [...b] as BoundingBox),
        boxCount: matchedBoxes.length,
        verificationStatus: 'pending',
        consensusStatus: 'pending',
        finalReviewerId: null,
        doctorNote: '',
        impressionRelevancePrior: prior,
        updatedAt: nowIso,
      });
    }

    cases.push({
      imageId,
      split,
      imageUrl,
      rawFindingText,
      rawImpressionText,
      atomicImpression,
      findingStats: (cols[iStatFinding] ?? '').trim(),
      impressionStats: (cols[iStatImpression] ?? '').trim(),
      previewText: firstAbnormalText || atomicFindings[0]?.text || rawFindingText,
      totalFindings: atomicFindings.length,
      abnormalFindings: abnormalCount,
      normalFindings: normalCount,
      suspiciousFindings: suspiciousCount,
      uncertainFindings: uncertainCount,
      manualFindings: manualCount,
      totalBboxes,
      verifiedFindings: 0,
      conflictFindings: 0,
      consensusStatus: 'pending',
    });
  }

  return { cases, findings };
}

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function boxesEqual(a: BoundingBox[], b: BoundingBox[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < 4; j++) {
      if (Math.abs(a[i][j] - b[i][j]) > 0.0002) return false;
    }
  }
  return true;
}

export function serializeFindingsToCsv(
  findings: Array<ReferenceFinding & { split?: string }>
): string {
  const headers = [
    'reference_finding_id',
    'image_id',
    'split',
    'abnormality_tag',
    'abnormality_status',
    'finding_text',
    'original_finding_text',
    'status',
    'boxes',
    'box_scores',
    'box_count',
    'verification_status',
    'consensus_status',
    'final_reviewer_id',
    'boxes_modified',
    'doctor_note',
    'updated_at',
  ];

  const lines = [headers.join(',')];

  for (const f of findings) {
    const modified = !boxesEqual(f.boxes, f.originalBoxes);
    const effectiveStatus =
      f.verificationStatus === 'verified'
        ? modified
          ? 'Verified_Adjusted'
          : 'Verified'
        : f.boxes.length === 0
          ? 'Manual_Required'
          : modified
            ? 'Adjusted'
            : f.csvStatus;

    const boxesJson = f.boxes.length > 0 ? JSON.stringify(f.boxes) : '';
    const scoresJson =
      f.boxScores.some((s) => s !== null) ? JSON.stringify(f.boxScores) : '';

    const cells = [
      f.id,
      f.imageId,
      f.split ?? '',
      f.abnormalityTag,
      f.abnormalityStatus,
      f.findingText,
      f.originalFindingText,
      effectiveStatus,
      boxesJson,
      scoresJson,
      String(f.boxes.length),
      f.verificationStatus,
      f.consensusStatus,
      f.finalReviewerId ?? '',
      modified ? 'yes' : 'no',
      f.doctorNote,
      f.updatedAt,
    ].map(escapeCsvCell);

    lines.push(cells.join(','));
  }

  return '\uFEFF' + lines.join('\r\n');
}
