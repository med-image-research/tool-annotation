import { mapAbnormalityTag } from '@/domain/abnormality';
import { normalizeBox, normalizeBoxScore } from '@/domain/bbox';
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

function parseBoxesField(raw: string | undefined): {
  boxes: BoundingBox[];
  boxScores: (number | null)[];
} {
  if (!raw?.trim()) return { boxes: [], boxScores: [] };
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

function parseAtomicLines(rawBlock: string | undefined): Array<{
  index: number;
  abnormalityTag: string;
  abnormalityStatus: AbnormalityStatus;
  text: string;
}> {
  if (!rawBlock?.trim()) return [];
  const lines = rawBlock
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  return lines.map((line, i) => {
    const match = line.match(/^(?:(\d+)\.\s*)?\[([^\]]+)\]\s*(.+)$/);
    if (!match) {
      return {
        index: i + 1,
        abnormalityTag: 'KHÁC',
        abnormalityStatus: 'other',
        text: line.replace(/^\d+\.\s*/, '').trim(),
      };
    }
    const idx = match[1] ? Number.parseInt(match[1], 10) : i + 1;
    const mapped = mapAbnormalityTag(match[2]);
    return {
      index: Number.isFinite(idx) ? idx : i + 1,
      abnormalityTag: mapped.tag,
      abnormalityStatus: mapped.status,
      text: match[3].trim(),
    };
  });
}

interface PreAnnotatedSeedItem {
  imageUrl: string;
  findingText: string;
  boxes: BoundingBox[];
  boxScores: (number | null)[];
  impressionRelevancePrior: 'yes' | 'no';
}

function parsePreAnnotatedLookup(csvText: string): Map<string, PreAnnotatedSeedItem[]> {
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
    const arr = map.get(imageId) ?? [];
    arr.push({
      imageUrl: (cols[iUrl] ?? '').trim(),
      findingText,
      boxes,
      boxScores,
      impressionRelevancePrior:
        (cols[iPrior] ?? '').trim().toLowerCase() === 'no' ? 'no' : 'yes',
    });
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
    ? parsePreAnnotatedLookup(preAnnotatedCsvText)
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
    const rawImpressionText = (cols[iRawImpression] ?? '').trim();
    const atomicImpression = parseAtomicLines(cols[iAtomicImpression]);
    const atomicFindings = parseAtomicLines(cols[iAtomicFinding]);
    const preItems = preLookup.get(imageId) ?? [];
    const imageUrl = preItems[0]?.imageUrl ?? '';

    let abnormalCount = 0;
    let normalCount = 0;
    let suspiciousCount = 0;
    let uncertainCount = 0;
    let manualCount = 0;
    let totalBboxes = 0;
    let firstAbnormalText = '';
    const matchedPre = new Set<number>();

    for (let fIdx = 0; fIdx < atomicFindings.length; fIdx++) {
      const item = atomicFindings[fIdx];
      const rfLabel = `RF${fIdx + 1}`;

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
        let bestIdx = -1;
        let bestSim = 0;
        const normItem = normalizeViText(item.text);

        for (let p = 0; p < preItems.length; p++) {
          if (matchedPre.has(p)) continue;
          const normPre = normalizeViText(preItems[p].findingText);
          if (normItem === normPre || normItem.includes(normPre) || normPre.includes(normItem)) {
            bestIdx = p;
            break;
          }
          const sim = tokenSimilarity(item.text, preItems[p].findingText);
          if (sim > bestSim && sim >= 0.45) {
            bestSim = sim;
            bestIdx = p;
          }
        }

        if (bestIdx >= 0) {
          matchedPre.add(bestIdx);
          matchedBoxes = preItems[bestIdx].boxes.map((b) => [...b] as BoundingBox);
          matchedScores = [...preItems[bestIdx].boxScores];
          prior = preItems[bestIdx].impressionRelevancePrior;
        }
      }

      totalBboxes += matchedBoxes.length;
      if (matchedBoxes.length === 0) manualCount++;

      findings.push({
        id: `${imageId}-${rfLabel}`,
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
