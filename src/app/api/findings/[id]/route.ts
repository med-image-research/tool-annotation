import { ReviewPermissionError } from '@/domain/findings/adjudication';
import { invalidateDatasetStats } from '@/server/cases/dataset-stats.cache';
import type { NextRequest } from 'next/server';
import { parseFindingPatch } from '@/domain/findings/finding-patch';
import { getSessionUser } from '@/server/auth/auth.service';
import { updateFinding } from '@/server/findings/findings.service';

export async function PATCH(
  req: NextRequest,
  ctx: RouteContext<'/api/findings/[id]'>
) {
  try {
    const { id } = await ctx.params;
    const body = await req.json().catch(() => null);
    const parsed = parseFindingPatch(body);
    if ('error' in parsed) {
      return Response.json({ error: parsed.error }, { status: 400 });
    }

    const user = await getSessionUser();
    if (!user)
      return Response.json(
        { error: 'Vui lòng nhập tên trước khi đánh giá.' },
        { status: 401 }
      );
    const result = await updateFinding(id, parsed.patch, user);

    if (!result) {
      return Response.json({ error: 'Finding not found' }, { status: 404 });
    }

    invalidateDatasetStats();
    return Response.json(result);
  } catch (err) {
    if (err instanceof ReviewPermissionError)
      return Response.json({ error: err.message }, { status: 403 });
    console.error('Failed to update finding:', err);
    return Response.json(
      { error: 'Failed to update finding' },
      { status: 500 }
    );
  }
}

// Legacy clients may still send DELETE: record a private rejection, never delete shared data.
export async function DELETE(
  _req: NextRequest,
  ctx: RouteContext<'/api/findings/[id]'>
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return Response.json(
        { error: 'Vui lòng đăng nhập để đánh giá finding' },
        { status: 401 }
      );
    }
    const { id } = await ctx.params;
    const result = await updateFinding(
      id,
      { reviewDecision: 'rejected' },
      user
    );
    if (!result) {
      return Response.json({ error: 'Finding not found' }, { status: 404 });
    }
    invalidateDatasetStats();
    return Response.json({ ...result, imageId: result.finding.imageId });
  } catch (err) {
    if (err instanceof ReviewPermissionError)
      return Response.json({ error: err.message }, { status: 403 });
    console.error('Failed to reject finding:', err);
    return Response.json(
      { error: 'Failed to reject finding' },
      { status: 500 }
    );
  }
}
