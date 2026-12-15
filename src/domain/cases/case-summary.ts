import type { CaseSummary, DatasetStats, XrayCase } from '@/lib/types/cases';

export function deriveCaseSummary(
  c: Pick<XrayCase, 'imageId' | 'split' | 'previewText' | 'findings'>
): CaseSummary {
  const summary: CaseSummary = {
    imageId: c.imageId,
    split: c.split,
    previewText: c.previewText,
    totalFindings: c.findings.length,
    abnormalFindings: 0,
    normalFindings: 0,
    suspiciousFindings: 0,
    uncertainFindings: 0,
    manualFindings: 0,
    totalBboxes: 0,
    verifiedFindings: 0,
    conflictFindings: 0,
    consensusStatus: 'pending',
  };
  let resolved = 0;
  let agreedOrResolved = 0;
  let inProgress = false;

  for (const finding of c.findings) {
    summary.totalBboxes += finding.boxes.length;
    if (finding.boxes.length === 0 && finding.abnormalityStatus !== 'normal') {
      summary.manualFindings++;
    }
    switch (finding.abnormalityStatus) {
      case 'abnormal':
        summary.abnormalFindings++;
        break;
      case 'normal':
        summary.normalFindings++;
        break;
      case 'suspicious':
        summary.suspiciousFindings++;
        break;
      case 'uncertain':
        summary.uncertainFindings++;
        break;
    }
    if (finding.verificationStatus === 'verified') summary.verifiedFindings++;
    if (finding.consensusStatus === 'conflict') summary.conflictFindings++;
    if (finding.consensusStatus === 'resolved') resolved++;
    if (isResolvedCase(finding)) agreedOrResolved++;
    if (
      finding.consensusStatus !== 'pending' ||
      (finding.reviews?.length ?? 0) > 0
    )
      inProgress = true;
  }

  if (summary.conflictFindings > 0) {
    summary.consensusStatus = 'conflict';
  } else if (summary.totalFindings > 0 && resolved === summary.totalFindings) {
    summary.consensusStatus = 'resolved';
  } else if (
    summary.totalFindings > 0 &&
    (agreedOrResolved === summary.totalFindings ||
      summary.verifiedFindings === summary.totalFindings)
  ) {
    summary.consensusStatus = 'agreed';
  } else if (summary.verifiedFindings > 0 || inProgress) {
    summary.consensusStatus = 'in_progress';
  }
  return summary;
}

export function isResolvedCase(c: { consensusStatus: string }): boolean {
  return c.consensusStatus === 'agreed' || c.consensusStatus === 'resolved';
}

const SUMMARY_STAT_KEYS = [
  'totalFindings',
  'abnormalFindings',
  'normalFindings',
  'suspiciousFindings',
  'uncertainFindings',
  'verifiedFindings',
  'totalBboxes',
  'manualFindings',
] as const satisfies readonly (keyof CaseSummary & keyof DatasetStats)[];

export function applyStatsDelta(
  stats: DatasetStats,
  previous: CaseSummary,
  next: CaseSummary
): DatasetStats {
  const updated = { ...stats };
  for (const key of SUMMARY_STAT_KEYS) {
    updated[key] += next[key] - previous[key];
  }
  if (stats.reviewedFindings !== undefined) {
    updated.reviewedFindings =
      stats.reviewedFindings +
      (next.reviewedFindings ?? next.verifiedFindings) -
      (previous.reviewedFindings ?? previous.verifiedFindings);
  }
  updated.conflictCases +=
    Number(next.consensusStatus === 'conflict') -
    Number(previous.consensusStatus === 'conflict');
  updated.resolvedCases +=
    Number(isResolvedCase(next)) - Number(isResolvedCase(previous));
  return updated;
}

export function deriveDatasetStats(
  cases: readonly CaseSummary[]
): DatasetStats {
  const stats: DatasetStats = {
    totalCases: cases.length,
    totalFindings: 0,
    abnormalFindings: 0,
    normalFindings: 0,
    suspiciousFindings: 0,
    uncertainFindings: 0,
    verifiedFindings: 0,
    conflictCases: 0,
    resolvedCases: 0,
    totalBboxes: 0,
    aiBboxes: 0,
    availableModels: [],
    manualFindings: 0,
  };
  for (const c of cases) {
    if (c.reviewedFindings !== undefined)
      stats.reviewedFindings =
        (stats.reviewedFindings ?? 0) + c.reviewedFindings;
    for (const key of SUMMARY_STAT_KEYS) stats[key] += c[key];
    stats.aiBboxes += c.aiBboxes ?? 0;
    if (c.consensusStatus === 'conflict') stats.conflictCases++;
    if (isResolvedCase(c)) stats.resolvedCases++;
  }
  return stats;
}
