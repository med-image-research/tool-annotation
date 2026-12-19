import type { NextRequest } from 'next/server';
import { getSessionUser } from '@/server/auth/auth.service';
import { adjudicateFinding } from '@/server/findings/adjudication.service';
import { invalidateDatasetStats } from '@/server/cases/dataset-stats.cache';
import {
  InvalidAdjudicationError,
  ReviewPermissionError,
} from '@/domain/findings/adjudication';
import { isAdjudicatorUser } from '@/domain/findings/consensus';
import type { AdjudicationAction, ReviewVersion } from '@/lib/types/findings';

interface AdjudicationRequest extends ReviewVersion {
  action?: AdjudicationAction;
  peers?: ReviewVersion[];
}

function isReviewVersion(value: unknown): value is ReviewVersion {
  return (
    !!value &&
    typeof value === 'object' &&
    'reviewerId' in value &&
    typeof value.reviewerId === 'string' &&
    !!value.reviewerId.trim() &&
    'reviewUpdatedAt' in value &&
    typeof value.reviewUpdatedAt === 'string' &&
    Number.isFinite(Date.parse(value.reviewUpdatedAt))
  );
}

function isAdjudicationRequest(body: unknown): body is AdjudicationRequest {
  if (!isReviewVersion(body)) return false;
  if ('action' in body && body.action !== 'accept' && body.action !== 'reject')
    return false;
  if (
    'peers' in body &&
    (!Array.isArray(body.peers) ||
      !body.peers.every(
        (peer: unknown) =>
          isReviewVersion(peer) && Object.keys(peer).length === 2
      ))
  )
    return false;
  return Object.keys(body).every((key) =>
    ['reviewerId', 'reviewUpdatedAt', 'action', 'peers'].includes(key)
  );
}

export async function POST(
  req: NextRequest,
  ctx: RouteContext<'/api/findings/[id]/adjudicate'>
) {
  try {
    const user = await getSessionUser();
    if (!user)
      return Response.json({ error: 'Vui lòng đăng nhập.' }, { status: 401 });
    if (!isAdjudicatorUser(user))
      return Response.json(
        { error: 'Chỉ adjudicator được duyệt đánh giá.' },
        { status: 403 }
      );
    const body: unknown = await req.json().catch(() => null);
    if (!isAdjudicationRequest(body)) {
      return Response.json(
        {
          error: 'Gửi reviewerId và reviewUpdatedAt của đánh giá cần duyệt.',
        },
        { status: 400 }
      );
    }
    const { id } = await ctx.params;
    const result = await adjudicateFinding(
      id,
      body.reviewerId,
      user,
      body.reviewUpdatedAt,
      body.action ?? 'accept',
      body.peers ?? []
    );
    if (!result)
      return Response.json(
        { error: 'Không tìm thấy finding.' },
        { status: 404 }
      );
    invalidateDatasetStats();
    return Response.json(result);
  } catch (error) {
    if (
      error instanceof InvalidAdjudicationError ||
      error instanceof ReviewPermissionError
    ) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    console.error('Failed to adjudicate finding:', error);
    return Response.json(
      { error: 'Không lưu được kết quả duyệt. Hãy thử lại.' },
      { status: 500 }
    );
  }
}
