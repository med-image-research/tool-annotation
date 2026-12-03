import 'server-only';
import { mapAbnormalityTag } from '@/domain/abnormality';
import { normalizeBoxScore } from '@/domain/bbox';
import { deriveCaseSummary, deriveDatasetStats } from '@/domain/case-summary';
import type {
  BoundingBox,
  CaseFilter,
  CaseSummary,
  CasesPagePayload,
  DatasetStats,
  FindingMutationResponse,
  FindingPatchInput,
  ReferenceFinding,
  SplitFilter,
  VerificationStatus,
  XrayCase,
} from '@/lib/types';
import { clearsRequiredBoxes } from '@/domain/finding-review';
import { mutateLocalStore, readLocalStore } from './local-store.persistence';

function updateCaseSummary(
  localCases: XrayCase[],
  imageId: string,
  findings: ReferenceFinding[]
): CaseSummary | null {
  const index = localCases.findIndex((c) => c.imageId === imageId);
  if (index < 0) return null;
  const summary = deriveCaseSummary({ ...localCases[index], findings });
  localCases[index] = { ...localCases[index], ...summary, findings };
  return summary;
}

export async function getLocalStats(): Promise<DatasetStats> {
  const { cases } = await readLocalStore();
  return deriveDatasetStats(cases);
}

export async function listLocalCases(params: {
  page: number;
  limit: number;
  filter: CaseFilter;
  split: SplitFilter;
  q: string;
}): Promise<CasesPagePayload> {
  const { cases: localCases } = await readLocalStore();
  const qLower = params.q.toLowerCase();
  const offset = (params.page - 1) * params.limit;

  const filtered = localCases.filter((c) => {
    if (params.split !== 'all' && c.split !== params.split) return false;
    if (
      params.filter === 'pending' &&
      (c.consensusStatus === 'agreed' ||
        c.consensusStatus === 'resolved' ||
        (c.totalFindings > 0 && c.verifiedFindings === c.totalFindings))
    ) {
      return false;
    }
    if (params.filter === 'abnormal' && c.abnormalFindings === 0 && c.suspiciousFindings === 0) {
      return false;
    }
    if (params.filter === 'has_boxes' && c.totalBboxes === 0) return false;
    if (params.filter === 'manual' && c.manualFindings === 0) return false;
    if (params.filter === 'conflict' && c.consensusStatus !== 'conflict') return false;
    if (
      params.filter === 'verified' &&
      c.consensusStatus !== 'agreed' &&
      c.consensusStatus !== 'resolved' &&
      !(c.totalFindings > 0 && c.verifiedFindings === c.totalFindings)
    ) {
      return false;
    }
    if (qLower) {
      return (
        c.imageId.toLowerCase().includes(qLower) ||
        c.rawFindingText.toLowerCase().includes(qLower) ||
        c.previewText.toLowerCase().includes(qLower)
      );
    }
    return true;
  });

  const stats = deriveDatasetStats(localCases);
  return {
    cases: filtered.slice(offset, offset + params.limit),
    totalMatched: filtered.length,
    page: params.page,
    limit: params.limit,
    stats,
  };
}

export async function getLocalCaseDetail(imageId: string): Promise<XrayCase | null> {
  const { cases: localCases, findings: localFindings } = await readLocalStore();
  const c = localCases.find((item) => item.imageId === imageId);
  if (!c) return null;
  return {
    ...c,
    findings: localFindings
      .filter((f) => f.imageId === imageId)
      .sort((a, b) => a.rfIndex - b.rfIndex),
  };
}

export async function updateLocalFinding(
  id: string,
  patch: FindingPatchInput,
  sanitizedBoxes: BoundingBox[] | undefined,
  nowIso: string
): Promise<FindingMutationResponse | null> {
  return mutateLocalStore((store) => {
    const { cases: localCases, findings: localFindings } = store;
    const targetIdx = localFindings.findIndex((f) => f.id === id);
    if (targetIdx === -1) return null;

    const current = localFindings[targetIdx];
    const nextBoxes = sanitizedBoxes ?? current.boxes;
    const mappedTag =
      patch.abnormalityTag !== undefined
        ? mapAbnormalityTag(patch.abnormalityTag)
        : { tag: current.abnormalityTag, status: current.abnormalityStatus };

    const emptiedAbnormalBoxes = clearsRequiredBoxes(patch, {
      boxes: nextBoxes,
      abnormalityStatus: mappedTag.status,
    });

    const updated: ReferenceFinding = {
      ...current,
      boxes: nextBoxes,
      boxScores: nextBoxes.map((_, i) =>
        normalizeBoxScore(
          patch.boxScores !== undefined ? patch.boxScores[i] : current.boxScores?.[i]
        )
      ),
      boxCount: nextBoxes.length,
      findingText: patch.findingText?.trim() || current.findingText,
      abnormalityTag: mappedTag.tag,
      abnormalityStatus: mappedTag.status,
      verificationStatus:
        patch.verificationStatus ??
        (emptiedAbnormalBoxes ? 'pending' : current.verificationStatus),
      doctorNote: patch.doctorNote !== undefined ? patch.doctorNote : current.doctorNote,
      updatedAt: nowIso,
    };
    localFindings[targetIdx] = updated;

    const caseSummary = updateCaseSummary(
      localCases,
      current.imageId,
      localFindings.filter((f) => f.imageId === current.imageId)
    );

    return { finding: updated, caseSummary };
  });
}

export async function verifyLocalCaseFindings(
  imageId: string,
  verificationStatus: VerificationStatus,
  nowIso: string
): Promise<{ findings: ReferenceFinding[]; caseSummary: CaseSummary | null }> {
  return mutateLocalStore((store) => {
    const { cases: localCases, findings: localFindings } = store;
    const updatedList: ReferenceFinding[] = [];

    for (let i = 0; i < localFindings.length; i++) {
      if (localFindings[i].imageId === imageId) {
        localFindings[i] = { ...localFindings[i], verificationStatus, updatedAt: nowIso };
        updatedList.push(localFindings[i]);
      }
    }

    const caseSummary = updateCaseSummary(localCases, imageId, updatedList);

    return { findings: updatedList, caseSummary };
  });
}

export async function deleteLocalFinding(
  id: string
): Promise<{ imageId: string; caseSummary: CaseSummary | null } | null> {
  return mutateLocalStore((store) => {
    const { cases: localCases, findings: localFindings } = store;
    const target = localFindings.find((f) => f.id === id);
    if (!target) return null;

    const remainingFindings = localFindings.filter((f) => f.id !== id);
    const caseFindings = remainingFindings.filter((f) => f.imageId === target.imageId);

    const caseSummary = updateCaseSummary(localCases, target.imageId, caseFindings);

    store.findings = remainingFindings;
    return { imageId: target.imageId, caseSummary };
  });
}

export async function getLocalFindingsForExport(): Promise<
  Array<ReferenceFinding & { split: string }>
> {
  const { cases: localCases, findings: localFindings } = await readLocalStore();
  const splitByImg = new Map(localCases.map((c) => [c.imageId, c.split]));
  return localFindings.map((f) => ({
    ...f,
    split: splitByImg.get(f.imageId) ?? 'train',
  }));
}
