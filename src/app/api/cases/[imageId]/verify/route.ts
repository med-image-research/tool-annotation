import { ReviewPermissionError } from '@/domain/findings/adjudication';
import { invalidateDatasetStats } from '@/server/cases/dataset-stats.cache';
import type { NextRequest } from 'next/server';
import { getSessionUser } from '@/server/auth/auth.service';
import { verifyCaseFindings } from '@/server/cases/case-verification.service';
import {
  IncompleteCaseReviewError,
  parseCaseVerification,
} from '@/domain/cases/case-review';

export async function POST(
  req: NextRequest,
  ctx: RouteContext<'/api/cases/[imageId]/verify'>
) {
  try {
    const { imageId } = await ctx.params;
    const parsed = parseCaseVerification(await req.json().catch(() => null));
    if ('error' in parsed) {
      return Response.json({ error: parsed.error }, { status: 400 });
    }

    const user = await getSessionUser();
    if (!user)
      return Response.json(
        { error: 'Vui lòng nhập tên trước khi đánh giá.' },
        { status: 401 }
      );
    const result = await verifyCaseFindings(
      decodeURIComponent(imageId),
      parsed.verificationStatus,
      user
    );
    invalidateDatasetStats();
    return Response.json(result);
  } catch (err) {
    if (err instanceof ReviewPermissionError)
      return Response.json({ error: err.message }, { status: 403 });
    if (err instanceof IncompleteCaseReviewError) {
      return Response.json(
        { error: err.message, findingId: err.findingId },
        { status: 422 }
      );
    }
    console.error('Failed to verify case:', err);
    return Response.json(
      { error: 'Failed to update case verification' },
      { status: 500 }
    );
  }
}
