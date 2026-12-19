import type { FindingMutationResponse } from '@/lib/types/api';
import type {
  AdjudicationAction,
  ReviewVersion,
  FindingPatchInput,
} from '@/lib/types/findings';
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

export function adjudicateFindingApi(
  findingId: string,
  reviewerId: string,
  reviewUpdatedAt: string,
  action: AdjudicationAction = 'accept',
  peers?: ReviewVersion[]
): Promise<FindingMutationResponse> {
  return requestJson(
    `/api/findings/${encodeURIComponent(findingId)}/adjudicate`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reviewerId, reviewUpdatedAt, action, peers }),
    }
  );
}
