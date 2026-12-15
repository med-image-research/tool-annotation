'use client';

import { useCallback, useEffect, useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { CaseFilter, CaseSummary, XrayCase } from '@/lib/types/cases';
import { fetchCasesPageApi } from '@/client/cases.api';
import { workstationKeys } from '@/hooks/queries/query-keys';

interface UseCaseNavigationOptions {
  selectedImageId: string | null;
  caseSummaries: CaseSummary[];
  totalMatched: number;
  page: number;
  limit: number;
  filter: CaseFilter;
  debouncedQuery: string;
  modelFilter?: string;
  setPage: (p: number) => void;
  onSelectImageId: (id: string) => void;
  onResetCaseUiState: (cachedFirstFindingId: string | null) => void;
}

export function useCaseNavigation({
  selectedImageId,
  caseSummaries,
  totalMatched,
  page,
  limit,
  filter,
  debouncedQuery,
  modelFilter = 'both',
  setPage,
  onSelectImageId,
  onResetCaseUiState,
}: UseCaseNavigationOptions) {
  const queryClient = useQueryClient();

  const currentIndexInPage = useMemo(
    () =>
      selectedImageId
        ? caseSummaries.findIndex((c) => c.imageId === selectedImageId)
        : -1,
    [caseSummaries, selectedImageId]
  );

  const globalCurrentIndex =
    currentIndexInPage >= 0 ? (page - 1) * limit + currentIndexInPage : -1;

  const selectCase = useCallback(
    (imageId: string, pushUrl = true) => {
      onSelectImageId(imageId);
      const cached = queryClient.getQueryData<XrayCase>(
        workstationKeys.caseDetail(imageId)
      );
      onResetCaseUiState(cached ? (cached.findings[0]?.id ?? null) : null);

      if (pushUrl) {
        const targetPath = `/case/${encodeURIComponent(imageId)}`;
        if (window.location.pathname !== targetPath) {
          window.history.pushState(null, '', targetPath);
        }
      }
    },
    [onResetCaseUiState, onSelectImageId, queryClient]
  );

  useEffect(() => {
    if (selectedImageId && window.location.pathname === '/') {
      window.history.replaceState(
        null,
        '',
        `/case/${encodeURIComponent(selectedImageId)}`
      );
    }
  }, [selectedImageId]);

  useEffect(() => {
    const onPopState = () => {
      const match = window.location.pathname.match(/^\/case\/([^/]+)/);
      if (match) selectCase(decodeURIComponent(match[1]), false);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [selectCase]);

  const loadPageAndSelectEdge = useCallback(
    async (targetPage: number, pickLast: boolean) => {
      const params = {
        page: targetPage,
        limit,
        filter,
        q: debouncedQuery,
        model: modelFilter,
      };
      setPage(targetPage);
      const data = await queryClient.fetchQuery({
        queryKey: workstationKeys.casesPage(params),
        queryFn: ({ signal }) => fetchCasesPageApi(params, signal),
      });
      if (data.cases.length > 0) {
        const target = pickLast
          ? data.cases[data.cases.length - 1]
          : data.cases[0];
        selectCase(target.imageId);
      }
    },
    [
      debouncedQuery,
      filter,
      limit,
      modelFilter,
      queryClient,
      selectCase,
      setPage,
    ]
  );

  const goPrevCase = useCallback(async () => {
    if (caseSummaries.length === 0) return;
    if (currentIndexInPage > 0) {
      selectCase(caseSummaries[currentIndexInPage - 1].imageId);
    } else if (page > 1) {
      await loadPageAndSelectEdge(page - 1, true);
    }
  }, [
    caseSummaries,
    currentIndexInPage,
    loadPageAndSelectEdge,
    page,
    selectCase,
  ]);

  const goNextCase = useCallback(async () => {
    if (caseSummaries.length === 0) return;
    if (
      currentIndexInPage >= 0 &&
      currentIndexInPage < caseSummaries.length - 1
    ) {
      selectCase(caseSummaries[currentIndexInPage + 1].imageId);
      return;
    }
    const totalPages = Math.max(1, Math.ceil(totalMatched / limit));
    if (page < totalPages) {
      await loadPageAndSelectEdge(page + 1, false);
    }
  }, [
    caseSummaries,
    currentIndexInPage,
    limit,
    loadPageAndSelectEdge,
    page,
    selectCase,
    totalMatched,
  ]);

  const totalPages = Math.max(1, Math.ceil(totalMatched / limit));
  const hasNextCase =
    (currentIndexInPage >= 0 &&
      currentIndexInPage < caseSummaries.length - 1) ||
    page < totalPages;

  return {
    currentIndexInPage,
    globalCurrentIndex,
    hasNextCase,
    selectCase,
    goPrevCase,
    goNextCase,
  };
}
