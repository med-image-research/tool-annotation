import type { NextRequest } from 'next/server';
import type { BoundingBox, VerificationStatus } from '@/lib/types';
import { getSessionUser } from '@/server/auth.service';
import { updateFinding } from '@/server/findings.service';

export async function PATCH(
  req: NextRequest,
  ctx: RouteContext<'/api/findings/[id]'>
) {
  try {
    const { id } = await ctx.params;
    const body = (await req.json()) as {
      boxes?: BoundingBox[];
      boxScores?: (number | null)[];
      findingText?: string;
      abnormalityTag?: string;
      verificationStatus?: VerificationStatus;
      doctorNote?: string;
      reviewDecision?: 'approved' | 'rejected';
      isFinalResolution?: boolean;
    };

    if (
      body.verificationStatus !== undefined &&
      body.verificationStatus !== 'pending' &&
      body.verificationStatus !== 'verified'
    ) {
      return Response.json({ error: 'Invalid verificationStatus' }, { status: 400 });
    }

    if (body.boxes !== undefined && !Array.isArray(body.boxes)) {
      return Response.json({ error: 'boxes must be an array' }, { status: 400 });
    }

    if (body.doctorNote !== undefined && typeof body.doctorNote !== 'string') {
      return Response.json({ error: 'doctorNote must be a string' }, { status: 400 });
    }

    if (body.findingText !== undefined && typeof body.findingText !== 'string') {
      return Response.json({ error: 'findingText must be a string' }, { status: 400 });
    }

    if (
      body.reviewDecision !== undefined &&
      body.reviewDecision !== 'approved' &&
      body.reviewDecision !== 'rejected'
    ) {
      return Response.json({ error: 'Invalid reviewDecision' }, { status: 400 });
    }

    const user = await getSessionUser();
    const result = await updateFinding(
      decodeURIComponent(id),
      {
        boxes: body.boxes,
        boxScores: body.boxScores,
        findingText: body.findingText,
        abnormalityTag: body.abnormalityTag,
        verificationStatus: body.verificationStatus,
        doctorNote: body.doctorNote,
        reviewDecision: body.reviewDecision,
        isFinalResolution: body.isFinalResolution,
      },
      user
    );

    if (!result) {
      return Response.json({ error: 'Finding not found' }, { status: 404 });
    }

    return Response.json(result);
  } catch (err) {
    console.error('Failed to update finding:', err);
    return Response.json({ error: 'Failed to update finding' }, { status: 500 });
  }
}
