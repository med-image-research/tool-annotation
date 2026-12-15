import { normalizeBox } from '../annotations/bbox';
import type { BoundingBox } from '@/lib/types/geometry';
import type { FindingPatchInput } from '@/lib/types/findings';

type FindingPatchResult = { patch: FindingPatchInput } | { error: string };

export function parseFindingPatch(input: unknown): FindingPatchResult {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { error: 'Finding patch must be an object' };
  }
  const body = input as Record<string, unknown>;
  for (const key of ['findingText', 'abnormalityTag', 'doctorNote'] as const) {
    if (body[key] !== undefined && typeof body[key] !== 'string') {
      return { error: `${key} must be a string` };
    }
  }
  if (
    body.verificationStatus !== undefined &&
    body.verificationStatus !== 'pending' &&
    body.verificationStatus !== 'verified'
  ) {
    return { error: 'Invalid verificationStatus' };
  }
  if (
    body.reviewDecision !== undefined &&
    body.reviewDecision !== 'approved' &&
    body.reviewDecision !== 'rejected' &&
    body.reviewDecision !== 'draft'
  ) {
    return { error: 'Invalid reviewDecision' };
  }
  if (
    body.isFinalResolution !== undefined &&
    typeof body.isFinalResolution !== 'boolean'
  ) {
    return { error: 'isFinalResolution must be a boolean' };
  }
  if (
    body.boxScores !== undefined &&
    (!Array.isArray(body.boxScores) ||
      body.boxScores.some(
        (score) =>
          score !== null &&
          (typeof score !== 'number' || !Number.isFinite(score))
      ))
  ) {
    return { error: 'boxScores must contain only finite numbers or null' };
  }

  let boxes: BoundingBox[] | undefined;
  if (body.boxes !== undefined) {
    if (!Array.isArray(body.boxes)) return { error: 'boxes must be an array' };
    boxes = [];
    for (const raw of body.boxes) {
      const box = normalizeBox(raw);
      if (!box) return { error: 'Invalid bounding box' };
      boxes.push(box);
    }
  }

  const validated = body as FindingPatchInput;
  return {
    patch: {
      boxes,
      boxScores: validated.boxScores,
      findingText: validated.findingText,
      abnormalityTag: validated.abnormalityTag,
      verificationStatus: validated.verificationStatus,
      doctorNote: validated.doctorNote,
      reviewDecision: validated.reviewDecision,
      isFinalResolution: validated.isFinalResolution,
    },
  };
}
