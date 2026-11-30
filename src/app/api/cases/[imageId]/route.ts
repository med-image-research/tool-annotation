import type { NextRequest } from 'next/server';
import { connection } from 'next/server';
import { getCaseDetail } from '@/lib/db';

export async function GET(
  _req: NextRequest,
  ctx: RouteContext<'/api/cases/[imageId]'>
) {
  await connection();
  try {
    const { imageId } = await ctx.params;
    const decoded = decodeURIComponent(imageId);
    const detail = await getCaseDetail(decoded);
    if (!detail) {
      return Response.json({ error: 'Case not found' }, { status: 404 });
    }
    return Response.json(
      { xrayCase: detail },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('Failed to load case detail:', err);
    return Response.json({ error: 'Không thể tải chi tiết ca chụp' }, { status: 500 });
  }
}
