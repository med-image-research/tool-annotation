import type { QueryClient, QueryKey } from '@tanstack/react-query';
import {
  applyStatsDelta,
  deriveCaseSummary,
} from '@/domain/cases/case-summary';
import type { CaseSummary, XrayCase } from '@/lib/types/cases';
import type { AuthUser } from '@/lib/types/auth';
import { deriveViewerCaseSummary } from '@/domain/cases/viewer-summary';
import type {
  FindingMutationResponse,
  CasesPagePayload,
} from '@/lib/types/api';
import { workstationKeys } from './query-keys';

export interface CaseMutationContext {
  previousCase: XrayCase | undefined;
  previousPages: [QueryKey, CasesPagePayload | undefined][];
  imageId: string;
}

export function syncPagesCacheWithSummary(
  queryClient: QueryClient,
  nextSummary: CaseSummary
) {
  queryClient.setQueriesData<CasesPagePayload>(
    { queryKey: workstationKeys.casesRoot() },
    (old) => {
      if (!old) return old;
      const prev = old.cases.find((c) => c.imageId === nextSummary.imageId);
      if (!prev) return old;

      const mergedSummary = {
        ...nextSummary,
        aiBboxes: prev.aiBboxes,
      };
      return {
        ...old,
        cases: old.cases.map((c) =>
          c.imageId === nextSummary.imageId ? mergedSummary : c
        ),
        stats: applyStatsDelta(old.stats, prev, mergedSummary),
      };
    }
  );
}

export function rollbackCaseCaches(
  queryClient: QueryClient,
  ctx?: CaseMutationContext
) {
  if (!ctx) return;
  queryClient.setQueryData(
    workstationKeys.caseDetail(ctx.imageId),
    ctx.previousCase
  );
  for (const [key, data] of ctx.previousPages) {
    queryClient.setQueryData<CasesPagePayload>(key, (current) => {
      if (!current || !data) return current;
      const previous = data.cases.find((c) => c.imageId === ctx.imageId);
      const next = current.cases.find((c) => c.imageId === ctx.imageId);
      if (!previous || !next) return current;
      return {
        ...current,
        cases: current.cases.map((c) =>
          c.imageId === ctx.imageId ? previous : c
        ),
        stats: applyStatsDelta(current.stats, next, previous),
      };
    });
  }
}

export async function snapshotCaseCaches(
  queryClient: QueryClient,
  imageId: string
): Promise<CaseMutationContext> {
  await Promise.all([
    queryClient.cancelQueries({
      queryKey: workstationKeys.caseDetail(imageId),
    }),
    queryClient.cancelQueries({ queryKey: workstationKeys.casesRoot() }),
  ]);
  return {
    imageId,
    previousCase: queryClient.getQueryData<XrayCase>(
      workstationKeys.caseDetail(imageId)
    ),
    previousPages: queryClient.getQueriesData<CasesPagePayload>({
      queryKey: workstationKeys.casesRoot(),
    }),
  };
}

export function setOptimisticCase(
  queryClient: QueryClient,
  nextCase: XrayCase,
  viewer?: AuthUser
) {
  const summary = viewer
    ? deriveViewerCaseSummary(nextCase, viewer)
    : deriveCaseSummary(nextCase);
  queryClient.setQueryData(workstationKeys.caseDetail(nextCase.imageId), {
    ...nextCase,
    ...summary,
  });
  syncPagesCacheWithSummary(queryClient, summary);
}

/** Both reviewer edits and adjudication reconcile the same detail/list cache contracts. */
export function syncFindingMutationResult(
  queryClient: QueryClient,
  imageId: string,
  data: FindingMutationResponse
) {
  queryClient.setQueryData<XrayCase>(
    workstationKeys.caseDetail(imageId),
    (previous) =>
      previous
        ? {
            ...previous,
            ...(data.caseSummary ?? {}),
            findings: previous.findings.map((finding) =>
              finding.id === data.finding.id ? data.finding : finding
            ),
          }
        : previous
  );
  if (data.caseSummary)
    syncPagesCacheWithSummary(queryClient, data.caseSummary);
}
