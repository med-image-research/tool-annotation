'use client';

import { useEffect } from 'react';
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { fetchCasesPageApi, type CasesQueryParams } from '@/client/cases.api';
import { getXrayImageSrc } from '@/lib/images/urls';
import type { CaseSummary, XrayCase } from '@/lib/types/cases';
import type { CasesPagePayload } from '@/lib/types/api';
import {
  caseDetailQueryOptions,
  workstationKeys,
} from '@/hooks/queries/query-keys';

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
    queryFn: ({ signal }) => fetchCasesPageApi(params, signal),
    initialData: isInitialQuery ? initialPage : undefined,
    placeholderData: keepPreviousData,
    staleTime: 0,
    refetchOnWindowFocus: true,
    refetchInterval: 30_000,
  });
}

export function useCaseDetailQuery(
  imageId: string | null,
  initialCase: XrayCase | null
) {
  return useQuery({
    ...caseDetailQueryOptions(imageId ?? ''),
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
  const nextImageId =
    currentIndex >= 0 ? cases[currentIndex + 1]?.imageId : undefined;
  const followingImageId =
    currentIndex >= 0 ? cases[currentIndex + 2]?.imageId : undefined;

  useEffect(() => {
    if (!nextImageId && !followingImageId) return;
    const connection = (
      navigator as Navigator & {
        connection?: { saveData?: boolean; effectiveType?: string };
      }
    ).connection;
    if (
      connection?.saveData ||
      ['slow-2g', '2g'].includes(connection?.effectiveType ?? '')
    )
      return;
    for (const imageId of [nextImageId, followingImageId]) {
      if (!imageId) continue;
      const img = new window.Image();
      img.fetchPriority = 'low';
      img.src = getXrayImageSrc(imageId);
      void queryClient.prefetchQuery(caseDetailQueryOptions(imageId, 'low'));
    }
  }, [nextImageId, followingImageId, queryClient]);
}
