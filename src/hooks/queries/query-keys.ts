import { queryOptions } from '@tanstack/react-query';
import { fetchCaseDetailApi, type CasesQueryParams } from '@/client/cases.api';

export const workstationKeys = {
  all: ['workstation'] as const,
  writes: () => ['workstation', 'write'] as const,
  casesRoot: () => ['workstation', 'cases'] as const,
  casesPage: (params: CasesQueryParams) =>
    ['workstation', 'cases', params] as const,
  caseDetail: (imageId: string) => ['workstation', 'case', imageId] as const,
};

export function caseDetailQueryOptions(
  imageId: string,
  priority: RequestPriority = 'auto'
) {
  return queryOptions({
    queryKey: workstationKeys.caseDetail(imageId),
    queryFn: ({ signal }) => fetchCaseDetailApi(imageId, signal, priority),
    staleTime: 60_000,
  });
}
