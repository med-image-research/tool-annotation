import 'server-only';
import {
  acceptReviewerOpinion,
  reviewerOpinions,
} from '@/domain/findings/adjudication';
import { deriveViewerCaseSummary } from '@/domain/cases/viewer-summary';
import { mapAbnormalityTag } from '@/domain/findings/abnormality';
import { normalizeBoxScore } from '@/domain/annotations/bbox';
import {
  deriveCaseSummary,
  deriveDatasetStats,
} from '@/domain/cases/case-summary';
import type { AuthUser } from '@/lib/types/auth';
import type { BoundingBox } from '@/lib/types/geometry';
import type {
  CaseFilter,
  CaseSummary,
  DatasetStats,
  SplitFilter,
  XrayCase,
} from '@/lib/types/cases';
import type {
  CasesPagePayload,
  FindingMutationResponse,
} from '@/lib/types/api';
import type {
  FindingPatchInput,
  ReferenceFinding,
  VerificationStatus,
} from '@/lib/types/findings';
import {
  mergeFindingReview,
  projectFindingForViewer,
} from '@/domain/findings/consensus';
import {
  applyFindingPatch,
  applyCaseVerification,
} from '@/domain/findings/finding-updates';
import { clearsRequiredBoxes } from '@/domain/findings/finding-review';
import { assertCaseReadyForVerification } from '@/domain/cases/case-review';
import {
  mutateLocalStore,
  readLocalStore,
} from '@/server/persistence/local/local-store.persistence';

/** Preserve every author's review while keeping canonical annotations behind consensus. */
function mergeLocalReview(
  stored: ReferenceFinding,
  projection: ReferenceFinding,
  user: AuthUser
): ReferenceFinding {
  const review = projection.reviews?.find((item) => item.userId === user.id);
  if (!review) return stored;
  const merged = mergeFindingReview(stored.reviews ?? [], review);
  return {
    ...(merged.consensusStatus === 'agreed' ||
    merged.consensusStatus === 'resolved'
      ? projection
      : stored),
    ...merged,
    updatedAt: projection.updatedAt,
  };
}

function updateCaseSummary(
  localCases: XrayCase[],
  imageId: string,
  findings: ReferenceFinding[],
  viewer?: AuthUser | null
): CaseSummary | null {
  const index = localCases.findIndex((c) => c.imageId === imageId);
  if (index < 0) return null;
  const summary = deriveCaseSummary({ ...localCases[index], findings });
  localCases[index] = { ...localCases[index], ...summary, findings };
  return viewer
    ? deriveViewerCaseSummary({ ...localCases[index], findings }, viewer)
    : summary;
}

export async function getLocalStats(): Promise<DatasetStats> {
  const { cases } = await readLocalStore();
  return deriveDatasetStats(cases);
}

export async function listLocalCases(
  params: {
    page: number;
    limit: number;
    filter: CaseFilter;
    split: SplitFilter;
    q: string;
  },
  viewer?: AuthUser | null
): Promise<CasesPagePayload> {
  const { cases, findings } = await readLocalStore();
  const byImage = Map.groupBy(findings, (f) => f.imageId);
  const localCases = cases.map((c) => ({
    ...c,
    ...deriveViewerCaseSummary(
      { ...c, findings: byImage.get(c.imageId) ?? [] },
      viewer
    ),
  }));
  const qLower = params.q.toLowerCase();
  const offset = (params.page - 1) * params.limit;

  const filtered = localCases.filter((c) => {
    if (params.split !== 'all' && c.split !== params.split) return false;
    if (
      params.filter === 'reviewable' &&
      !(byImage.get(c.imageId) ?? []).some(
        (f) =>
          f.consensusStatus !== 'resolved' &&
          reviewerOpinions(f).some((r) => r.decision !== 'draft')
      )
    )
      return false;
    if (params.filter === 'adjudicated' && c.consensusStatus !== 'resolved')
      return false;
    if (params.filter === 'unstarted' && c.consensusStatus !== 'pending')
      return false;
    if (params.filter === 'in_progress' && c.consensusStatus !== 'in_progress')
      return false;
    if (
      params.filter === 'pending' &&
      (c.consensusStatus === 'agreed' ||
        c.consensusStatus === 'resolved' ||
        (c.totalFindings > 0 && c.verifiedFindings === c.totalFindings))
    ) {
      return false;
    }
    if (
      params.filter === 'abnormal' &&
      c.abnormalFindings === 0 &&
      c.suspiciousFindings === 0
    ) {
      return false;
    }
    if (params.filter === 'has_boxes' && c.totalBboxes === 0) return false;
    if (params.filter === 'manual' && c.manualFindings === 0) return false;
    if (params.filter === 'conflict' && c.consensusStatus !== 'conflict')
      return false;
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

export async function getLocalCaseDetail(
  imageId: string,
  viewer?: AuthUser | null
): Promise<XrayCase | null> {
  const { cases: localCases, findings: localFindings } = await readLocalStore();
  const c = localCases.find((item) => item.imageId === imageId);
  if (!c) return null;
  const findings = localFindings
    .filter((finding) => finding.imageId === imageId)
    .sort((a, b) => a.rfIndex - b.rfIndex);
  return {
    ...c,
    ...deriveViewerCaseSummary({ ...c, findings }, viewer),
    findings: findings.map((finding) =>
      projectFindingForViewer(finding, viewer)
    ),
  };
}

export async function updateLocalFinding(
  id: string,
  patch: FindingPatchInput,
  sanitizedBoxes: BoundingBox[] | undefined,
  nowIso: string,
  user?: AuthUser | null
): Promise<FindingMutationResponse | null> {
  return mutateLocalStore((store) => {
    const { cases: localCases, findings: localFindings } = store;
    const targetIdx = localFindings.findIndex((f) => f.id === id);
    if (targetIdx === -1) return null;

    const current = localFindings[targetIdx];
    if (user) {
      const projection = applyFindingPatch(
        projectFindingForViewer(current, user),
        patch,
        user,
        nowIso
      );
      localFindings[targetIdx] = mergeLocalReview(current, projection, user);
      const caseSummary = updateCaseSummary(
        localCases,
        current.imageId,
        localFindings.filter((finding) => finding.imageId === current.imageId),
        user
      );
      return { finding: projection, caseSummary };
    }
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
          patch.boxScores !== undefined
            ? patch.boxScores[i]
            : current.boxScores?.[i]
        )
      ),
      boxCount: nextBoxes.length,
      findingText: patch.findingText?.trim() || current.findingText,
      abnormalityTag: mappedTag.tag,
      abnormalityStatus: mappedTag.status,
      verificationStatus:
        patch.verificationStatus ??
        (emptiedAbnormalBoxes ? 'pending' : current.verificationStatus),
      doctorNote:
        patch.doctorNote !== undefined ? patch.doctorNote : current.doctorNote,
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
  nowIso: string,
  user?: AuthUser | null
): Promise<{ findings: ReferenceFinding[]; caseSummary: CaseSummary | null }> {
  return mutateLocalStore((store) => {
    const { cases: localCases, findings: localFindings } = store;
    const updatedList: ReferenceFinding[] = [];

    assertCaseReadyForVerification(
      localFindings.filter((finding) => finding.imageId === imageId),
      verificationStatus,
      user
    );

    for (let i = 0; i < localFindings.length; i++) {
      if (localFindings[i].imageId === imageId) {
        if (user) {
          const projection = applyCaseVerification(
            projectFindingForViewer(localFindings[i], user),
            verificationStatus,
            user,
            nowIso
          );
          localFindings[i] = mergeLocalReview(
            localFindings[i],
            projection,
            user
          );
          updatedList.push(projection);
        } else {
          localFindings[i] = {
            ...localFindings[i],
            verificationStatus,
            updatedAt: nowIso,
          };
          updatedList.push(localFindings[i]);
        }
      }
    }

    const caseSummary = updateCaseSummary(
      localCases,
      imageId,
      localFindings.filter((finding) => finding.imageId === imageId),
      user
    );

    return { findings: updatedList, caseSummary };
  });
}

export async function deleteLocalFinding(
  id: string,
  viewer?: AuthUser | null
): Promise<{ imageId: string; caseSummary: CaseSummary | null } | null> {
  return mutateLocalStore((store) => {
    const { cases: localCases, findings: localFindings } = store;
    const target = localFindings.find((f) => f.id === id);
    if (!target) return null;

    const remainingFindings = localFindings.filter((f) => f.id !== id);
    const caseFindings = remainingFindings.filter(
      (f) => f.imageId === target.imageId
    );

    const caseSummary = updateCaseSummary(
      localCases,
      target.imageId,
      caseFindings,
      viewer
    );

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

export async function adjudicateLocalFinding(
  id: string,
  reviewerId: string,
  user: AuthUser,
  nowIso: string,
  reviewUpdatedAt: string
): Promise<FindingMutationResponse | null> {
  return mutateLocalStore((store) => {
    const index = store.findings.findIndex((finding) => finding.id === id);
    if (index < 0) return null;
    const finding = acceptReviewerOpinion(
      store.findings[index],
      reviewerId,
      user,
      nowIso,
      reviewUpdatedAt
    );
    store.findings[index] = finding;
    const caseSummary = updateCaseSummary(
      store.cases,
      finding.imageId,
      store.findings.filter((item) => item.imageId === finding.imageId),
      user
    );
    return { finding, caseSummary };
  });
}
