import type { NextRequest } from 'next/server';
import { getSessionUser } from '@/server/auth/auth.service';
import { adjudicateFinding } from '@/server/findings/adjudication.service';
import { invalidateDatasetStats } from '@/server/cases/dataset-stats.cache';
import {
  InvalidAdjudicationError,
  ReviewPermissionError,
} from '@/domain/findings/adjudication';
import { isAdjudicatorUser } from '@/domain/findings/consensus';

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
    const body = await req.json().catch(() => null);
    if (
      !body ||
      typeof body.reviewerId !== 'string' ||
      !body.reviewerId.trim() ||
      typeof body.reviewUpdatedAt !== 'string' ||
      !Number.isFinite(Date.parse(body.reviewUpdatedAt)) ||
      (body.action !== undefined &&
        body.action !== 'accept' &&
        body.action !== 'reject') ||
      Object.keys(body).some(
        (key) => !['reviewerId', 'reviewUpdatedAt', 'action'].includes(key)
      )
    ) {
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
      body.action ?? 'accept'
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
