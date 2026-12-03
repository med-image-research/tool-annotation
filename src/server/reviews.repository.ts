import 'server-only';
import { getDb } from '@/db';
import { findingReviews } from '@/db/schema';
import type { FindingReview } from '@/lib/types';

export function upsertFindingReview(review: FindingReview, updatedAt: Date) {
  const values = {
    decision: review.decision,
    findingTextSnapshot: review.findingTextSnapshot,
    abnormalityTagSnapshot: review.abnormalityTagSnapshot,
    boxesSnapshot: review.boxesSnapshot,
    note: review.note,
    isFinalResolution: review.isFinalResolution,
    updatedAt,
  };
  return getDb()
    .insert(findingReviews)
    .values({
      findingId: review.findingId,
      imageId: review.imageId,
      userId: review.userId,
      ...values,
    })
    .onConflictDoUpdate({
      target: [findingReviews.findingId, findingReviews.userId],
      set: values,
    });
}
