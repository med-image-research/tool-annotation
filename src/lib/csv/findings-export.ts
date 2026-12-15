import type { ReferenceFinding } from '@/lib/types/findings';

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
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
    'doctor_note',
    'updated_at',
  ];

  const lines = [headers.join(',')];

  for (const f of findings) {
    const effectiveStatus =
      f.verificationStatus === 'verified'
        ? 'Verified'
        : f.boxes.length === 0
          ? 'Manual_Required'
          : 'Annotated';

    const boxesJson = f.boxes.length > 0 ? JSON.stringify(f.boxes) : '';
    const scoresJson = f.boxScores.some((s) => s !== null)
      ? JSON.stringify(f.boxScores)
      : '';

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
      f.doctorNote,
      f.updatedAt,
    ].map(escapeCsvCell);

    lines.push(cells.join(','));
  }

  return '\uFEFF' + lines.join('\r\n');
}
