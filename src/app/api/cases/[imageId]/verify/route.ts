import type { NextRequest } from 'next/server';
import type { VerificationStatus } from '@/lib/types';
import { getSessionUser } from '@/server/auth.service';
import { verifyCaseFindings } from '@/server/case-verification.service';

export async function POST(
  req: NextRequest,
  ctx: RouteContext<'/api/cases/[imageId]/verify'>
) {
  try {
    const { imageId } = await ctx.params;
    const body = (await req.json()) as { verificationStatus?: VerificationStatus };
    const status = body.verificationStatus;
    if (status !== 'pending' && status !== 'verified') {
      return Response.json({ error: 'Invalid verificationStatus' }, { status: 400 });
    }

    const user = await getSessionUser();
    const result = await verifyCaseFindings(decodeURIComponent(imageId), status, user);
    return Response.json(result);
  } catch (err) {
    console.error('Failed to verify case:', err);
    return Response.json({ error: 'Failed to update case verification' }, { status: 500 });
  }
}
