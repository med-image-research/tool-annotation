'use client';

import { useId } from 'react';
import { Check, ClipboardCheck, X, MessageSquareText } from 'lucide-react';
import {
  getOpinionDisposition,
  reviewerOpinions,
} from '@/domain/findings/adjudication';
import {
  getFinalReview,
  isCommittedDecision,
} from '@/domain/findings/consensus';
import { isFindingMissingRequiredBoxes } from '@/domain/findings/finding-review';
import { mapAbnormalityTag } from '@/domain/findings/abnormality';
import type {
  AdjudicationAction,
  ReferenceFinding,
  FindingReview,
} from '@/lib/types/findings';
import { AbnormalityBadge } from '@/components/ui/AbnormalityBadge';
import { FilterBadge } from '@/components/ui/FilterBadge';

interface AdjudicationPanelProps {
  width: number;
  findings: ReferenceFinding[];
  activeFindingId: string | null;
  previewUserId: string | null;
  saving: boolean;
  error: string | null;
  onSelectFinding: (id: string) => void;
  onPreview: (review: FindingReview) => void;
  onDecision: (review: FindingReview, action: AdjudicationAction) => void;
}

export function AdjudicationPanel({
  width,
  findings,
  activeFindingId,
  previewUserId,
  saving,
  error,
  onSelectFinding,
  onPreview,
  onDecision,
}: AdjudicationPanelProps) {
  const previewGroupId = useId();
  const finding =
    findings.find((item) => item.id === activeFindingId) ?? findings[0];
  const opinions = finding ? reviewerOpinions(finding) : [];
  const finalReview = getFinalReview(finding?.reviews ?? []);
  const resolvedCount = findings.filter(
    (item) => item.consensusStatus === 'resolved'
  ).length;
  return (
    <aside
      aria-label="Duyệt đánh giá reviewer"
      style={{ width }}
      className="shrink-0 flex min-h-0 flex-col border-l border-[var(--border-main)] bg-[var(--bg-panel)]"
    >
      <div className="shrink-0 space-y-3 border-b border-[var(--border-main)] p-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <ClipboardCheck
              aria-hidden="true"
              className="size-4 text-[var(--accent-text)]"
            />
            Đánh giá của reviewer
          </h2>
          <span className="text-xs tabular-nums text-[var(--text-secondary)]">
            {resolvedCount}/{findings.length} đã duyệt
          </span>
        </div>
        <div
          role="group"
          aria-label="Chọn finding để duyệt"
          className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto"
        >
          {findings.map((item) => (
            <FilterBadge
              key={item.id}
              active={item.id === finding?.id}
              onClick={() => onSelectFinding(item.id)}
              tone={item.consensusStatus === 'conflict' ? 'warning' : 'default'}
            >
              <span className="inline-flex items-center gap-1">
                {item.rfLabel}
                {item.consensusStatus === 'resolved' && (
                  <Check aria-label="Đã duyệt" className="size-3" />
                )}
              </span>
            </FilterBadge>
          ))}
        </div>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
        {finding && (
          <div className="space-y-2 pb-1">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-semibold text-[var(--accent-text)]">
                {finding.rfLabel}
              </span>
              <AbnormalityBadge status={finding.abnormalityStatus} />
            </div>
            <p className="text-sm leading-relaxed text-[var(--text-primary)]">
              {finding.originalFindingText || finding.findingText}
            </p>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              Chọn thẻ reviewer để xem khung. Chấp nhận một bản sẽ tự đánh dấu
              các bản còn lại là Không đồng ý.
            </p>
          </div>
        )}
        {error && (
          <p
            role="alert"
            className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300"
          >
            {error}
          </p>
        )}
        {opinions.length === 0 && (
          <div className="rounded-xl border border-dashed border-[var(--border-strong)] px-4 py-10 text-center">
            <MessageSquareText
              aria-hidden="true"
              className="mx-auto mb-3 size-6 text-[var(--text-muted)]"
            />
            <p className="text-sm font-medium text-[var(--text-primary)]">
              Chưa có đánh giá
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
              Annotation của reviewer sẽ xuất hiện tại đây sau khi được lưu.
            </p>
          </div>
        )}
        {opinions.map((review) => {
          const previewing = previewUserId === review.userId;
          const disposition = finding
            ? getOpinionDisposition(finding, review)
            : 'pending';
          const accepted = disposition === 'accepted';
          const rejected = disposition === 'rejected';
          const previewId = `${previewGroupId}-${review.userId}`;
          const abnormality = mapAbnormalityTag(review.abnormalityTagSnapshot);
          const missingBoxes =
            review.decision === 'approved' &&
            isFindingMissingRequiredBoxes({
              abnormalityStatus: abnormality.status,
              boxes: review.boxesSnapshot,
            });
          const canAccept =
            isCommittedDecision(review.decision) && !missingBoxes;
          return (
            <section
              key={review.userId}
              aria-label={`Đánh giá của ${review.displayName}`}
              data-adjudication={disposition}
              className={`overflow-hidden rounded-xl border ${previewing ? 'border-[var(--accent-border)] bg-[var(--bg-card-active)]' : 'border-[var(--border-main)] bg-[var(--bg-card)]'}`}
            >
              <div className="relative">
                <input
                  id={previewId}
                  type="radio"
                  name={`${previewGroupId}-${finding?.id}`}
                  value={review.userId}
                  checked={previewing}
                  onChange={() => onPreview(review)}
                  className="peer sr-only"
                />
                <label
                  htmlFor={previewId}
                  className="absolute inset-0 cursor-pointer rounded-t-xl peer-focus-visible:outline-2 peer-focus-visible:outline-offset-[-2px] peer-focus-visible:outline-[var(--accent-text)]"
                >
                  <span className="sr-only">
                    Xem khung của {review.displayName}
                  </span>
                </label>
                <div className="pointer-events-none space-y-3 p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="break-words text-sm font-semibold text-[var(--text-primary)]">
                        {review.displayName}
                      </h3>
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">
                        {review.boxesSnapshot.length} bbox
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-md px-2 py-1 text-[11px] font-medium ${review.decision === 'draft' ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300' : review.decision === 'rejected' ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300' : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'}`}
                    >
                      {review.decision === 'draft'
                        ? 'Bản nháp'
                        : review.decision === 'rejected'
                          ? 'Reviewer: Không đồng ý'
                          : 'Reviewer: Xác nhận'}
                    </span>
                  </div>
                  <AbnormalityBadge status={abnormality.status} />
                  <p className="text-[13px] leading-relaxed text-[var(--text-primary)]">
                    {review.findingTextSnapshot}
                  </p>
                  {review.note && (
                    <blockquote className="whitespace-pre-wrap border-l-2 border-[var(--border-strong)] pl-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {review.note}
                    </blockquote>
                  )}
                  {!canAccept && (
                    <p className="text-xs text-[var(--text-muted)]">
                      {missingBoxes
                        ? 'Thiếu bbox tổn thương.'
                        : 'Đang làm, chưa thể duyệt.'}
                    </p>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 border-t border-[var(--border-main)] px-3.5 py-2.5">
                <button
                  type="button"
                  aria-pressed={accepted}
                  disabled={saving || !canAccept || accepted}
                  onClick={() => {
                    onPreview(review);
                    onDecision(review, 'accept');
                  }}
                  className={`flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-medium transition-colors disabled:cursor-default disabled:aria-[pressed=false]:opacity-45 ${accepted ? 'bg-emerald-700 text-white' : 'border border-[var(--border-main)] text-[var(--accent-text)] hover:bg-[var(--accent-bg)]'}`}
                >
                  {accepted && (
                    <Check aria-hidden="true" className="size-3.5" />
                  )}
                  Chấp nhận
                </button>
                <button
                  type="button"
                  aria-pressed={rejected}
                  disabled={
                    saving ||
                    !isCommittedDecision(review.decision) ||
                    rejected ||
                    finalReview?.sourceReviewUserId === review.userId
                  }
                  onClick={() => {
                    onPreview(review);
                    onDecision(review, 'reject');
                  }}
                  className={`flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-medium transition-colors disabled:cursor-default disabled:aria-[pressed=false]:opacity-45 ${rejected ? 'bg-rose-700 text-white' : 'border border-[var(--border-main)] text-[var(--text-secondary)] hover:border-rose-500/40 hover:text-rose-600'}`}
                >
                  {rejected && <X aria-hidden="true" className="size-3.5" />}
                  Không đồng ý
                </button>
              </div>
            </section>
          );
        })}
      </div>
    </aside>
  );
}
