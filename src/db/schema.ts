import {
  bigserial,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core';
import type {
  AtomicImpressionItem,
  BoundingBox,
  PredictedBox,
} from '@/lib/types';

export const users = pgTable('users', {
  id: text('id').primaryKey(),
  username: text('username').notNull().unique(),
  displayName: text('display_name').notNull(),
  passwordHash: text('password_hash').notNull(),
  role: text('role').notNull().default('reviewer'),
  reviewerSlot: integer('reviewer_slot').unique(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const cases = pgTable(
  'cases',
  {
    imageId: text('image_id').primaryKey(),
    split: text('split').notNull().default('train'),
    imageUrl: text('image_url').notNull().default(''),
    rawFindingText: text('raw_finding_text').notNull().default(''),
    rawImpressionText: text('raw_impression_text').notNull().default(''),
    atomicImpression: jsonb('atomic_impression')
      .$type<AtomicImpressionItem[]>()
      .notNull()
      .default([]),
    findingStats: text('finding_stats').notNull().default(''),
    impressionStats: text('impression_stats').notNull().default(''),
    previewText: text('preview_text').notNull().default(''),
    totalFindings: integer('total_findings').notNull().default(0),
    abnormalFindings: integer('abnormal_findings').notNull().default(0),
    normalFindings: integer('normal_findings').notNull().default(0),
    suspiciousFindings: integer('suspicious_findings').notNull().default(0),
    uncertainFindings: integer('uncertain_findings').notNull().default(0),
    manualFindings: integer('manual_findings').notNull().default(0),
    totalBboxes: integer('total_bboxes').notNull().default(0),
    verifiedFindings: integer('verified_findings').notNull().default(0),
    conflictFindings: integer('conflict_findings').notNull().default(0),
    consensusStatus: text('consensus_status').notNull().default('pending'),
    resolvedBy: text('resolved_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_cases_split_status').on(table.split, table.consensusStatus, table.imageId),
    index('idx_cases_abnormal').on(table.abnormalFindings, table.imageId),
    index('idx_cases_bboxes').on(table.totalBboxes, table.imageId),
    index('idx_cases_manual').on(table.manualFindings, table.imageId),
  ]
);

export const referenceFindings = pgTable(
  'reference_findings',
  {
    id: text('id').primaryKey(),
    imageId: text('image_id')
      .notNull()
      .references(() => cases.imageId, { onDelete: 'cascade' }),
    rfLabel: text('rf_label').notNull(),
    rfIndex: integer('rf_index').notNull().default(0),
    findingText: text('finding_text').notNull(),
    originalFindingText: text('original_finding_text').notNull().default(''),
    abnormalityTag: text('abnormality_tag').notNull().default('BÌNH THƯỜNG'),
    abnormalityStatus: text('abnormality_status').notNull().default('normal'),
    csvStatus: text('csv_status').notNull().default('Pending'),
    boxes: jsonb('boxes').$type<BoundingBox[]>().notNull().default([]),
    boxScores: jsonb('box_scores').$type<(number | null)[]>().notNull().default([]),
    originalBoxes: jsonb('original_boxes').$type<BoundingBox[]>().notNull().default([]),
    boxCount: integer('box_count').notNull().default(0),
    verificationStatus: text('verification_status').notNull().default('pending'),
    consensusStatus: text('consensus_status').notNull().default('pending'),
    finalReviewerId: text('final_reviewer_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    doctorNote: text('doctor_note').notNull().default(''),
    impressionRelevancePrior: text('impression_relevance_prior').notNull().default('yes'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_reference_findings_image_id').on(table.imageId, table.rfIndex),
    index('idx_reference_findings_status').on(
      table.verificationStatus,
      table.consensusStatus
    ),
    index('idx_reference_findings_abnormality').on(table.abnormalityStatus),
  ]
);

export const findingReviews = pgTable(
  'finding_reviews',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    findingId: text('finding_id')
      .notNull()
      .references(() => referenceFindings.id, { onDelete: 'cascade' }),
    imageId: text('image_id')
      .notNull()
      .references(() => cases.imageId, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    decision: text('decision').notNull().default('approved'),
    findingTextSnapshot: text('finding_text_snapshot').notNull().default(''),
    abnormalityTagSnapshot: text('abnormality_tag_snapshot').notNull().default(''),
    boxesSnapshot: jsonb('boxes_snapshot').$type<BoundingBox[]>().notNull().default([]),
    note: text('note').notNull().default(''),
    isFinalResolution: boolean('is_final_resolution').notNull().default(false),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique('finding_reviews_finding_id_user_id_key').on(table.findingId, table.userId),
    index('idx_finding_reviews_image_user').on(table.imageId, table.userId),
    index('idx_finding_reviews_finding').on(table.findingId),
  ]
);

export const modelInferences = pgTable(
  'model_inferences',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    imageId: text('image_id')
      .notNull()
      .references(() => cases.imageId, { onDelete: 'cascade' }),
    findingId: text('finding_id').references(() => referenceFindings.id, {
      onDelete: 'set null',
    }),
    runBatchId: text('run_batch_id').notNull().default(''),
    modelName: text('model_name').notNull(),
    modelVersion: text('model_version').notNull().default(''),
    predictedFinding: text('predicted_finding').notNull().default(''),
    predictedAbnormality: text('predicted_abnormality').notNull().default(''),
    predictedBoxes: jsonb('predicted_boxes').$type<PredictedBox[]>().notNull().default([]),
    latencyMs: integer('latency_ms'),
    rawOutput: jsonb('raw_output'),
    isSelected: boolean('is_selected').notNull().default(false),
    isStarred: boolean('is_starred').notNull().default(false),
    evaluatedBy: text('evaluated_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    evalNote: text('eval_note').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_model_inferences_image_model').on(table.imageId, table.modelName),
  ]
);
