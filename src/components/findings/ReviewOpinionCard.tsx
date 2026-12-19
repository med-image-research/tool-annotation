import { Check, X } from 'lucide-react';
import { AbnormalityBadge } from '@/components/ui/AbnormalityBadge';
import { isOpinionMissingBoxes } from '@/domain/findings/adjudication';
import { combinedNotes } from '@/domain/findings/review-comparison';
import { isCommittedDecision } from '@/domain/findings/consensus';
import { mapAbnormalityTag } from '@/domain/findings/abnormality';
import type {
  AdjudicationAction,
  FindingReview,
  OpinionDisposition,
} from '@/lib/types/findings';

const DECISION_BADGES = {
  draft: {
    label: 'Bản nháp',
    style: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
  },
  rejected: {
    label: 'Không đồng ý',
    style: 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
  },
  approved: {
    label: 'Đã xác nhận',
    style: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  },
} satisfies Record<FindingReview['decision'], { label: string; style: string }>;

function ComparedText({ text, other }: { text: string; other?: string }) {
  if (!other) return text;
  const words = text.trim().split(/\s+/);
  const reference = other.trim().split(/\s+/);
  const limit = Math.min(words.length, reference.length);
  let start = 0;
  let end = 0;
  while (start < limit && words[start] === reference[start]) start++;
  while (start + end < limit && words.at(-1 - end) === reference.at(-1 - end))
    end++;
  if (start + end === words.length) return text;
  return (
    <>
      {words.slice(0, start).join(' ')}{' '}
      <mark className="rounded-sm bg-amber-400/25 text-inherit">
        {words.slice(start, words.length - end).join(' ')}
      </mark>{' '}
      {words.slice(words.length - end).join(' ')}
    </>
  );
}

interface ReviewOpinionCardProps {
  group: FindingReview[];
  disposition: OpinionDisposition;
  previewGroupId: string;
  previewing: boolean;
  otherText?: string;
  saving: boolean;
  onPreview: (review: FindingReview) => void;
  onDecision: (group: FindingReview[], action: AdjudicationAction) => void;
}

export function ReviewOpinionCard({
  group,
  disposition,
  previewGroupId,
  previewing,
  otherText,
  saving,
  onPreview,
  onDecision,
}: ReviewOpinionCardProps) {
  const [review] = group;
  const names = group.map((r) => r.displayName).join(', ');
  const note = combinedNotes(group);
  const badge = DECISION_BADGES[review.decision];
  const accepted = disposition === 'accepted';
  const rejected = disposition === 'rejected';
  const previewId = `${previewGroupId}-${review.userId}`;
  const abnormality = mapAbnormalityTag(review.abnormalityTagSnapshot);
  const missingBoxes = isOpinionMissingBoxes(review);
  const committed = isCommittedDecision(review.decision);
  const canAccept = committed && !missingBoxes;
  function decide(action: AdjudicationAction) {
    onPreview(review);
    onDecision(group, action);
  }
  return (
    <section
      aria-label={`Đánh giá của ${names}`}
      data-adjudication={disposition}
      className={`overflow-hidden rounded-xl border ${previewing ? 'border-[var(--accent-border)] bg-[var(--bg-card-active)]' : 'border-[var(--border-main)] bg-[var(--bg-card)]'}`}
    >
      <div className="relative">
        <input
          id={previewId}
          type="radio"
          name={previewGroupId}
          value={review.userId}
          checked={previewing}
          onChange={() => onPreview(review)}
          className="peer sr-only"
        />
        <label
          htmlFor={previewId}
          className="absolute inset-0 cursor-pointer rounded-t-xl peer-focus-visible:outline-2 peer-focus-visible:outline-offset-[-2px] peer-focus-visible:outline-[var(--accent-text)]"
        >
          <span className="sr-only">Xem đánh giá của {names}</span>
        </label>
        <div className="pointer-events-none space-y-2 p-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="break-words text-sm font-semibold text-[var(--text-primary)]">
                {names}
              </h3>
              {abnormality.status !== 'normal' && (
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  {review.boxesSnapshot.length} khung
                </p>
              )}
            </div>
            <span
              className={`shrink-0 rounded-md px-2 py-1 text-[11px] font-medium ${badge.style}`}
            >
              {badge.label}
            </span>
          </div>
          <AbnormalityBadge status={abnormality.status} />
          <p className="text-[13px] leading-relaxed text-[var(--text-primary)]">
            <ComparedText text={review.findingTextSnapshot} other={otherText} />
          </p>
          {note && (
            <blockquote className="whitespace-pre-wrap border-l-2 border-[var(--border-strong)] pl-3 text-xs leading-relaxed text-[var(--text-secondary)]">
              {note}
            </blockquote>
          )}
          {!canAccept && (
            <p className="text-xs text-[var(--text-muted)]">
              {missingBoxes
                ? 'Bác sĩ cần bổ sung khung tổn thương trước khi chấp nhận.'
                : 'Chờ bác sĩ xác nhận bản nháp.'}
            </p>
          )}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 border-t border-[var(--border-main)] px-3 py-2">
        <button
          type="button"
          aria-pressed={accepted}
          disabled={saving || !canAccept || accepted}
          onClick={() => decide('accept')}
          className={`flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-medium transition-colors disabled:cursor-default disabled:aria-[pressed=false]:opacity-45 ${accepted ? 'bg-emerald-700 text-white' : 'border border-[var(--border-main)] text-[var(--accent-text)] hover:bg-[var(--accent-bg)]'}`}
        >
          {accepted && <Check aria-hidden="true" className="size-3.5" />}
          {group.length > 1 ? 'Chấp nhận chung' : 'Chấp nhận'}
        </button>
        <button
          type="button"
          aria-pressed={rejected}
          disabled={saving || !committed || rejected}
          onClick={() => decide('reject')}
          className={`flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-medium transition-colors disabled:cursor-default disabled:aria-[pressed=false]:opacity-45 ${rejected ? 'bg-rose-700 text-white' : 'border border-[var(--border-main)] text-[var(--text-secondary)] hover:border-rose-500/40 hover:text-rose-600'}`}
        >
          {rejected && <X aria-hidden="true" className="size-3.5" />}
          Không đồng ý
        </button>
      </div>
    </section>
  );
}
