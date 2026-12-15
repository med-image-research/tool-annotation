import type { CaseSummary } from '@/lib/types/cases';
import type { FindingMutationResponse } from '@/lib/types/api';
import type { FindingPatchInput } from '@/lib/types/findings';
import { requestJson } from './http';

export function updateFindingApi(
  findingId: string,
  patch: FindingPatchInput
): Promise<FindingMutationResponse> {
  return requestJson(`/api/findings/${encodeURIComponent(findingId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
}

export function deleteFindingApi(
  findingId: string
): Promise<{ imageId: string; caseSummary: CaseSummary | null }> {
  return requestJson(`/api/findings/${encodeURIComponent(findingId)}`, {
    method: 'DELETE',
  });
}
