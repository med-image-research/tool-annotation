import type { NextRequest } from 'next/server';
import { parseFindingPatch } from '@/domain/finding-patch';
import { getSessionUser } from '@/server/auth.service';
import { deleteFinding, updateFinding } from '@/server/findings.service';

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
    const result = await updateFinding(id, parsed.patch, user);

    if (!result) {
      return Response.json({ error: 'Finding not found' }, { status: 404 });
    }

    return Response.json(result);
  } catch (err) {
    console.error('Failed to update finding:', err);
    return Response.json({ error: 'Failed to update finding' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  ctx: RouteContext<'/api/findings/[id]'>
) {
  const user = await getSessionUser();
  if (!user) {
    return Response.json({ error: 'Vui lòng đăng nhập để xóa finding' }, { status: 401 });
  }

  try {
    const { id } = await ctx.params;
    const result = await deleteFinding(id);
    if (!result) {
      return Response.json({ error: 'Finding not found' }, { status: 404 });
    }
    return Response.json(result);
  } catch (err) {
    console.error('Failed to delete finding:', err);
    return Response.json({ error: 'Failed to delete finding' }, { status: 500 });
  }
}
