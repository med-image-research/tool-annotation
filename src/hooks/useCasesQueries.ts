'use client';

import { useEffect } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { getXrayImageSrc } from '@/lib/imageUrl';
import type { CaseSummary, CasesPagePayload, XrayCase } from '@/lib/types';
import {
  fetchCaseDetailApi,
  fetchCasesPageApi,
  workstationKeys,
  type CasesQueryParams,
} from './query-keys';

export function useCasesPageQuery(
  params: CasesQueryParams,
  initialPage: CasesPagePayload,
  initialFilter: CasesQueryParams['filter'] = 'all'
) {
  const isInitialQuery =
    params.page === initialPage.page &&
    params.limit === initialPage.limit &&
    params.filter === initialFilter &&
    params.q === '' &&
    (params.model === undefined || params.model === 'both');

  return useQuery({
    queryKey: workstationKeys.casesPage(params),
    queryFn: () => fetchCasesPageApi(params),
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
    queryFn: () => fetchCaseDetailApi(imageId!),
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
        queryFn: () => fetchCaseDetailApi(target.imageId),
        staleTime: 60_000,
      });
    }
  }, [cases, currentIndex, queryClient]);
}
