import { parseCsvRows } from '@/shared/csv.mjs';
export { parseCsvRows } from '@/shared/csv.mjs';
import { mapAbnormalityTag } from '@/domain/abnormality';
import type {
  AbnormalityStatus,
  AtomicImpressionItem,
  ReferenceFinding,
} from './types';

function parseAtomicLines(rawBlock: string): AtomicImpressionItem[] {
  if (!rawBlock || !rawBlock.trim()) return [];
  const lines = rawBlock
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const items: AtomicImpressionItem[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const match = line.match(/^(?:(\d+)\.\s*)?\[([^\]]+)\]\s*(.+)$/);
    if (match) {
      const idx = match[1] ? Number.parseInt(match[1], 10) : i + 1;
      const mapped = mapAbnormalityTag(match[2]);
      items.push({
        index: Number.isFinite(idx) ? idx : i + 1,
        abnormalityTag: mapped.tag,
        abnormalityStatus: mapped.status as AbnormalityStatus,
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

export interface CleanedCaseSeed {
  imageId: string;
  split: string;
  rawFindingText: string;
  rawImpressionText: string;
  atomicImpression: AtomicImpressionItem[];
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

export function parseCleaned5400Csv(cleanedCsvText: string): {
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

    let abnormalCount = 0;
    let normalCount = 0;
    let suspiciousCount = 0;
    let uncertainCount = 0;
    let manualCount = 0;
    let firstAbnormalText = '';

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

      if (item.abnormalityStatus !== 'normal') manualCount++;

      findings.push({
        id: `${imageId}-${rfLabel}`,
        imageId,
        rfLabel,
        rfIndex: fIdx,
        findingText: item.text,
        originalFindingText: item.text,
        abnormalityTag: item.abnormalityTag,
        abnormalityStatus: item.abnormalityStatus,
        boxes: [],
        boxScores: [],
        boxCount: 0,
        verificationStatus: 'pending',
        consensusStatus: 'pending',
        finalReviewerId: null,
        doctorNote: '',
        updatedAt: nowIso,
      });
    }

    cases.push({
      imageId,
      split,
      rawFindingText,
      rawImpressionText,
      atomicImpression,
      previewText: firstAbnormalText || atomicFindings[0]?.text || rawFindingText,
      totalFindings: atomicFindings.length,
      abnormalFindings: abnormalCount,
      normalFindings: normalCount,
      suspiciousFindings: suspiciousCount,
      uncertainFindings: uncertainCount,
      manualFindings: manualCount,
      totalBboxes: 0,
      verifiedFindings: 0,
      conflictFindings: 0,
      consensusStatus: 'pending',
    });
  }

  return { cases, findings };
}
