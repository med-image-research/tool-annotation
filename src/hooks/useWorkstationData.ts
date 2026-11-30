'use client';

import { useCallback, useEffect } from 'react';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { boxesEqual, mapAbnormalityTag } from '@/lib/csv';
import { getXrayImageSrc } from '@/lib/imageUrl';
import type {
  AuthUser,
  CaseFilter,
  CaseSummary,
  CasesPagePayload,
  ConsensusStatus,
  FindingMutationResponse,
  FindingPatchInput,
  FindingReview,
  ReferenceFinding,
  VerificationStatus,
  XrayCase,
} from '@/lib/types';

export interface CasesQueryParams {
  page: number;
  limit: number;
  filter: CaseFilter;
  q: string;
}

export const workstationKeys = {
  all: ['workstation'] as const,
  casesRoot: () => ['workstation', 'cases'] as const,
  casesPage: (params: CasesQueryParams) => ['workstation', 'cases', params] as const,
  caseDetail: (imageId: string) => ['workstation', 'case', imageId] as const,
};

async function fetchCasesPage(params: CasesQueryParams): Promise<CasesPagePayload> {
  const search = new URLSearchParams({
    page: String(params.page),
    limit: String(params.limit),
    filter: params.filter,
    q: params.q,
  });
  const res = await fetch(`/api/cases?${search.toString()}`);
  if (!res.ok) throw new Error('Failed to fetch cases');
  return res.json() as Promise<CasesPagePayload>;
}

async function fetchCaseDetail(imageId: string): Promise<XrayCase> {
  const res = await fetch(`/api/cases/${encodeURIComponent(imageId)}`);
  if (!res.ok) throw new Error('Failed to fetch case detail');
  const data = (await res.json()) as { xrayCase: XrayCase };
  return data.xrayCase;
}

function evaluateClientConsensus(reviews: FindingReview[]): {
  consensusStatus: ConsensusStatus;
  verificationStatus: VerificationStatus;
  finalReviewerId: string | null;
} {
  const finalRev = reviews.find((r) => r.isFinalResolution || r.reviewerSlot === 3);
  if (finalRev) {
    return {
      consensusStatus: 'resolved',
      verificationStatus: finalRev.decision === 'approved' ? 'verified' : 'pending',
      finalReviewerId: finalRev.userId,
    };
  }
  const r1 = reviews.find((r) => r.reviewerSlot === 1);
  const r2 = reviews.find((r) => r.reviewerSlot === 2);
  if (!r1 && !r2) {
    return { consensusStatus: 'pending', verificationStatus: 'pending', finalReviewerId: null };
  }
  if (!r1 || !r2) {
    return { consensusStatus: 'partial', verificationStatus: 'pending', finalReviewerId: null };
  }
  const agreed =
    r1.decision === r2.decision &&
    r1.findingTextSnapshot.trim() === r2.findingTextSnapshot.trim() &&
    r1.abnormalityTagSnapshot.trim() === r2.abnormalityTagSnapshot.trim() &&
    boxesEqual(r1.boxesSnapshot, r2.boxesSnapshot);

  if (agreed) {
    return {
      consensusStatus: 'agreed',
      verificationStatus: r1.decision === 'approved' ? 'verified' : 'pending',
      finalReviewerId: null,
    };
  }
  return { consensusStatus: 'conflict', verificationStatus: 'pending', finalReviewerId: null };
}

export function deriveSummaryFromCase(c: XrayCase): CaseSummary {
  const totalBboxes = c.findings.reduce((s, f) => s + f.boxes.length, 0);
  const manualFindings = c.findings.filter((f) => f.boxes.length === 0).length;
  const verifiedFindings = c.findings.filter(
    (f) => f.verificationStatus === 'verified'
  ).length;
  const conflictFindings = c.findings.filter(
    (f) => f.consensusStatus === 'conflict'
  ).length;
  const abnormalFindings = c.findings.filter(
    (f) => f.abnormalityStatus === 'abnormal'
  ).length;
  const normalFindings = c.findings.filter(
    (f) => f.abnormalityStatus === 'normal'
  ).length;
  const suspiciousFindings = c.findings.filter(
    (f) => f.abnormalityStatus === 'suspicious'
  ).length;
  const uncertainFindings = c.findings.filter(
    (f) => f.abnormalityStatus === 'uncertain'
  ).length;

  const consensusStatus: CaseSummary['consensusStatus'] =
    conflictFindings > 0
      ? 'conflict'
      : c.findings.length > 0 && c.findings.every((f) => f.consensusStatus === 'resolved')
        ? 'resolved'
        : c.findings.length > 0 && verifiedFindings === c.findings.length
          ? 'agreed'
          : verifiedFindings > 0 || c.findings.some((f) => f.consensusStatus !== 'pending')
            ? 'in_progress'
            : 'pending';

  return {
    imageId: c.imageId,
    split: c.split,
    imageUrl: c.imageUrl,
    previewText: c.previewText,
    totalFindings: c.findings.length,
    abnormalFindings,
    normalFindings,
    suspiciousFindings,
    uncertainFindings,
    manualFindings,
    totalBboxes,
    verifiedFindings,
    conflictFindings,
    consensusStatus,
  };
}

function updateCasesPagesCacheWithSummary(
  queryClient: QueryClient,
  nextSummary: CaseSummary
) {
  queryClient.setQueriesData<CasesPagePayload>(
    { queryKey: workstationKeys.casesRoot() },
    (old) => {
      if (!old) return old;
      const prev = old.cases.find((c) => c.imageId === nextSummary.imageId);
      if (!prev) return old;

      const wasConflict = prev.consensusStatus === 'conflict' ? 1 : 0;
      const nowConflict = nextSummary.consensusStatus === 'conflict' ? 1 : 0;
      const wasResolved =
        prev.consensusStatus === 'agreed' || prev.consensusStatus === 'resolved' ? 1 : 0;
      const nowResolved =
        nextSummary.consensusStatus === 'agreed' ||
        nextSummary.consensusStatus === 'resolved'
          ? 1
          : 0;

      return {
        ...old,
        cases: old.cases.map((c) =>
          c.imageId === nextSummary.imageId ? nextSummary : c
        ),
        stats: {
          ...old.stats,
          verifiedFindings:
            old.stats.verifiedFindings +
            (nextSummary.verifiedFindings - prev.verifiedFindings),
          totalBboxes:
            old.stats.totalBboxes + (nextSummary.totalBboxes - prev.totalBboxes),
          manualFindings:
            old.stats.manualFindings +
            (nextSummary.manualFindings - prev.manualFindings),
          conflictCases: old.stats.conflictCases + (nowConflict - wasConflict),
          resolvedCases: old.stats.resolvedCases + (nowResolved - wasResolved),
        },
      };
    }
  );
}

export function useCasesPageQuery(
  params: CasesQueryParams,
  initialPage: CasesPagePayload
) {
  const isInitialQuery =
    params.page === initialPage.page &&
    params.limit === initialPage.limit &&
    params.filter === 'all' &&
    params.q === '';

  return useQuery({
    queryKey: workstationKeys.casesPage(params),
    queryFn: () => fetchCasesPage(params),
    initialData: isInitialQuery ? initialPage : undefined,
    placeholderData: keepPreviousData,
  });
}

export function useCaseDetailQuery(
  imageId: string | null,
  initialCase: XrayCase | null
) {
  return useQuery({
    queryKey: workstationKeys.caseDetail(imageId ?? ''),
    queryFn: () => fetchCaseDetail(imageId!),
    enabled: Boolean(imageId),
    initialData:
      imageId && initialCase?.imageId === imageId ? initialCase : undefined,
  });
}

export function usePrefetchAdjacentCases(
  cases: CaseSummary[],
  currentIndex: number
) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (currentIndex < 0) return;
    const targets = [cases[currentIndex + 1], cases[currentIndex + 2]].filter(Boolean);
    for (const target of targets) {
      const img = new window.Image();
      img.src = getXrayImageSrc(target.imageId);
      void queryClient.prefetchQuery({
        queryKey: workstationKeys.caseDetail(target.imageId),
        queryFn: () => fetchCaseDetail(target.imageId),
        staleTime: 60_000,
      });
    }
  }, [cases, currentIndex, queryClient]);
}

export function useLocalFindingUpdater(imageId: string | null) {
  const queryClient = useQueryClient();

  return useCallback(
    (findingId: string, updater: (f: ReferenceFinding) => ReferenceFinding) => {
      if (!imageId) return;
      queryClient.setQueryData<XrayCase>(
        workstationKeys.caseDetail(imageId),
        (prev) => {
          if (!prev) return prev;
          const nextCase: XrayCase = {
            ...prev,
            findings: prev.findings.map((f) => (f.id === findingId ? updater(f) : f)),
          };
          updateCasesPagesCacheWithSummary(queryClient, deriveSummaryFromCase(nextCase));
          return nextCase;
        }
      );
    },
    [imageId, queryClient]
  );
}

export function useUpdateFindingMutation(currentUser: AuthUser) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      findingId,
      patch,
    }: {
      imageId: string;
      findingId: string;
      patch: FindingPatchInput;
    }) => {
      const res = await fetch(`/api/findings/${encodeURIComponent(findingId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error('Failed to update finding');
      return res.json() as Promise<FindingMutationResponse>;
    },
    onMutate: async ({ imageId, findingId, patch }) => {
      await queryClient.cancelQueries({
        queryKey: workstationKeys.caseDetail(imageId),
      });

      const previousCase = queryClient.getQueryData<XrayCase>(
        workstationKeys.caseDetail(imageId)
      );
      const previousPages = queryClient.getQueriesData<CasesPagePayload>({
        queryKey: workstationKeys.casesRoot(),
      });

      if (previousCase) {
        const nowIso = new Date().toISOString();
        const nextCase: XrayCase = {
          ...previousCase,
          findings: previousCase.findings.map((f) => {
            if (f.id !== findingId) return f;

            const nextBoxes = patch.boxes ?? f.boxes;
            const nextScores =
              patch.boxScores ?? nextBoxes.map((_, i) => f.boxScores?.[i] ?? null);
            const nextText = patch.findingText?.trim() || f.findingText;
            const mappedTag = patch.abnormalityTag
              ? mapAbnormalityTag(patch.abnormalityTag)
              : { tag: f.abnormalityTag, status: f.abnormalityStatus };
            const nextNote =
              patch.doctorNote !== undefined ? patch.doctorNote : f.doctorNote;

            let nextReviews = f.reviews ?? [];
            let nextConsensus = f.consensusStatus;
            let nextVerification = patch.verificationStatus ?? f.verificationStatus;
            let nextFinalReviewer = f.finalReviewerId;

            if (patch.reviewDecision !== undefined || patch.isFinalResolution) {
              const isFinal = Boolean(
                patch.isFinalResolution ||
                  currentUser.role === 'adjudicator' ||
                  currentUser.reviewerSlot === 3
              );
              const optRev: FindingReview = {
                id: nextReviews.find((r) => r.userId === currentUser.id)?.id ?? 0,
                findingId,
                imageId,
                userId: currentUser.id,
                username: currentUser.username,
                displayName: currentUser.displayName,
                reviewerSlot: currentUser.reviewerSlot,
                decision: patch.reviewDecision ?? 'approved',
                findingTextSnapshot: nextText,
                abnormalityTagSnapshot: mappedTag.tag,
                boxesSnapshot: nextBoxes,
                note: nextNote,
                isFinalResolution: isFinal,
                updatedAt: nowIso,
              };
              nextReviews = [
                ...nextReviews.filter((r) => r.userId !== currentUser.id),
                optRev,
              ].sort((a, b) => (a.reviewerSlot ?? 99) - (b.reviewerSlot ?? 99));

              const evaluated = evaluateClientConsensus(nextReviews);
              nextConsensus = evaluated.consensusStatus;
              nextVerification = evaluated.verificationStatus;
              nextFinalReviewer = evaluated.finalReviewerId;
            }

            return {
              ...f,
              boxes: nextBoxes,
              boxScores: nextScores,
              boxCount: nextBoxes.length,
              findingText: nextText,
              abnormalityTag: mappedTag.tag,
              abnormalityStatus: mappedTag.status,
              doctorNote: nextNote,
              reviews: nextReviews,
              consensusStatus: nextConsensus,
              verificationStatus: nextVerification,
              finalReviewerId: nextFinalReviewer,
              updatedAt: nowIso,
            };
          }),
        };

        const nextSummary = deriveSummaryFromCase(nextCase);
        queryClient.setQueryData(workstationKeys.caseDetail(imageId), {
          ...nextCase,
          ...nextSummary,
        });
        updateCasesPagesCacheWithSummary(queryClient, nextSummary);
      }

      return { previousCase, previousPages, imageId };
    },
    onError: (_err, _vars, ctx) => {
      if (!ctx) return;
      if (ctx.previousCase) {
        queryClient.setQueryData(
          workstationKeys.caseDetail(ctx.imageId),
          ctx.previousCase
        );
      }
      for (const [key, data] of ctx.previousPages) {
        queryClient.setQueryData(key, data);
      }
    },
    onSuccess: (data, { imageId, findingId }) => {
      queryClient.setQueryData<XrayCase>(
        workstationKeys.caseDetail(imageId),
        (prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            ...(data.caseSummary ?? {}),
            findings: prev.findings.map((f) =>
              f.id === findingId ? data.finding : f
            ),
          };
        }
      );
      if (data.caseSummary) {
        updateCasesPagesCacheWithSummary(queryClient, data.caseSummary);
      }
    },
  });
}

export function useVerifyCaseMutation(currentUser: AuthUser) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      imageId,
      verificationStatus,
    }: {
      imageId: string;
      verificationStatus: VerificationStatus;
    }) => {
      const res = await fetch(
        `/api/cases/${encodeURIComponent(imageId)}/verify`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ verificationStatus }),
        }
      );
      if (!res.ok) throw new Error('Failed to verify case');
      return res.json() as Promise<{
        findings: ReferenceFinding[];
        caseSummary: CaseSummary | null;
      }>;
    },
    onMutate: async ({ imageId, verificationStatus }) => {
      await queryClient.cancelQueries({
        queryKey: workstationKeys.caseDetail(imageId),
      });

      const previousCase = queryClient.getQueryData<XrayCase>(
        workstationKeys.caseDetail(imageId)
      );
      const previousPages = queryClient.getQueriesData<CasesPagePayload>({
        queryKey: workstationKeys.casesRoot(),
      });

      if (previousCase) {
        const nowIso = new Date().toISOString();
        const decision = verificationStatus === 'verified' ? 'approved' : 'rejected';
        const isFinal =
          currentUser.role === 'adjudicator' || currentUser.reviewerSlot === 3;

        const nextCase: XrayCase = {
          ...previousCase,
          findings: previousCase.findings.map((f) => {
            const optRev: FindingReview = {
              id: (f.reviews ?? []).find((r) => r.userId === currentUser.id)?.id ?? 0,
              findingId: f.id,
              imageId,
              userId: currentUser.id,
              username: currentUser.username,
              displayName: currentUser.displayName,
              reviewerSlot: currentUser.reviewerSlot,
              decision,
              findingTextSnapshot: f.findingText,
              abnormalityTagSnapshot: f.abnormalityTag,
              boxesSnapshot: f.boxes,
              note: f.doctorNote,
              isFinalResolution: isFinal,
              updatedAt: nowIso,
            };
            const nextReviews = [
              ...(f.reviews ?? []).filter((r) => r.userId !== currentUser.id),
              optRev,
            ].sort((a, b) => (a.reviewerSlot ?? 99) - (b.reviewerSlot ?? 99));
            const evaluated = evaluateClientConsensus(nextReviews);

            return {
              ...f,
              reviews: nextReviews,
              consensusStatus: evaluated.consensusStatus,
              verificationStatus: evaluated.verificationStatus,
              finalReviewerId: evaluated.finalReviewerId,
              updatedAt: nowIso,
            };
          }),
        };

        const nextSummary = deriveSummaryFromCase(nextCase);
        queryClient.setQueryData(workstationKeys.caseDetail(imageId), {
          ...nextCase,
          ...nextSummary,
        });
        updateCasesPagesCacheWithSummary(queryClient, nextSummary);
      }

      return { previousCase, previousPages, imageId };
    },
    onError: (_err, _vars, ctx) => {
      if (!ctx) return;
      if (ctx.previousCase) {
        queryClient.setQueryData(
          workstationKeys.caseDetail(ctx.imageId),
          ctx.previousCase
        );
      }
      for (const [key, data] of ctx.previousPages) {
        queryClient.setQueryData(key, data);
      }
    },
    onSuccess: (data, { imageId }) => {
      queryClient.setQueryData<XrayCase>(
        workstationKeys.caseDetail(imageId),
        (prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            ...(data.caseSummary ?? {}),
            findings: data.findings,
          };
        }
      );
      if (data.caseSummary) {
        updateCasesPagesCacheWithSummary(queryClient, data.caseSummary);
      }
    },
  });
}
