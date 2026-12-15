import 'server-only';
import { and, asc, eq, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { findingReviews, users } from '@/db/schema';
import type { FindingReview } from '@/lib/types/findings';
import { mapReviewJoinRow } from '@/server/persistence/postgres/mappers';

export async function listFindingReviews(
  filter: ({ findingId: string } | { imageId: string }) & { userId?: string }
): Promise<FindingReview[]> {
  const condition =
    'findingId' in filter
      ? eq(findingReviews.findingId, filter.findingId)
      : eq(findingReviews.imageId, filter.imageId);
  const rows = await getDb()
    .select({
      review: findingReviews,
      username: users.username,
      displayName: users.displayName,
      reviewerSlot: users.reviewerSlot,
      userRole: users.role,
    })
    .from(findingReviews)
    .innerJoin(users, eq(users.id, findingReviews.userId))
    .where(
      and(
        condition,
        filter.userId ? eq(findingReviews.userId, filter.userId) : undefined
      )
    )
    .orderBy(
      sql`COALESCE(${users.reviewerSlot}, 99) ASC`,
      asc(findingReviews.updatedAt)
    );
  return rows.map(mapReviewJoinRow);
}

export function upsertFindingReviews(
  reviews: FindingReview[],
  updatedAt: Date
) {
  return getDb()
    .insert(findingReviews)
    .values(
      reviews.map((review) => ({
        findingId: review.findingId,
        imageId: review.imageId,
        userId: review.userId,
        decision: review.decision,
        findingTextSnapshot: review.findingTextSnapshot,
        abnormalityTagSnapshot: review.abnormalityTagSnapshot,
        boxesSnapshot: review.boxesSnapshot,
        note: review.note,
        isFinalResolution: review.isFinalResolution,
        sourceReviewUserId: review.sourceReviewUserId ?? null,
        adjudicationRejections: review.adjudicationRejections ?? [],
        updatedAt,
      }))
    )
    .onConflictDoUpdate({
      target: [findingReviews.findingId, findingReviews.userId],
      set: {
        decision: sql`excluded.decision`,
        findingTextSnapshot: sql`excluded.finding_text_snapshot`,
        abnormalityTagSnapshot: sql`excluded.abnormality_tag_snapshot`,
        boxesSnapshot: sql`excluded.boxes_snapshot`,
        note: sql`excluded.note`,
        isFinalResolution: sql`excluded.is_final_resolution`,
        sourceReviewUserId: sql`excluded.source_review_user_id`,
        adjudicationRejections: sql`excluded.adjudication_rejections`,
        updatedAt,
      },
    });
}
