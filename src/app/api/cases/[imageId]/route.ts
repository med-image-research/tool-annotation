import type { NextRequest } from 'next/server';
import { connection } from 'next/server';
import { getSessionUser } from '@/server/auth/auth.service';
import { getCaseDetail } from '@/server/cases/cases.service';

export async function GET(
  _req: NextRequest,
  ctx: RouteContext<'/api/cases/[imageId]'>
) {
  await connection();
  try {
    const user = await getSessionUser();
    if (!user)
      return Response.json({ error: 'Vui lòng đăng nhập.' }, { status: 401 });
    const { imageId } = await ctx.params;
    const detail = await getCaseDetail(decodeURIComponent(imageId), user);
    if (!detail) {
      return Response.json({ error: 'Case not found' }, { status: 404 });
    }
    return Response.json(
      { xrayCase: detail },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('Failed to load case detail:', err);
    return Response.json(
      { error: 'Không thể tải chi tiết ca chụp' },
      { status: 500 }
    );
  }
}
