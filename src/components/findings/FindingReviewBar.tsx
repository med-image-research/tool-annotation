'use client';

import {
  MessageSquareText,
  ShieldCheck,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react';
import type { AuthUser, ReferenceFinding } from '@/lib/types';

interface FindingReviewBarProps {
  finding: ReferenceFinding;
  currentUser: AuthUser | null;
  noteExpanded: boolean;
  onReview: (decision: 'approved' | 'rejected', isFinalResolution?: boolean) => void;
  onToggleNote: () => void;
  onUpdateNote: (note: string) => void;
}

export function FindingReviewBar({
  finding,
  currentUser,
  noteExpanded,
  onReview,
  onToggleNote,
  onUpdateNote,
}: FindingReviewBarProps) {
  const reviews = finding.reviews ?? [];
  const r1 = reviews.find((r) => r.reviewerSlot === 1);
  const r2 = reviews.find((r) => r.reviewerSlot === 2);
  const r3 = reviews.find((r) => r.reviewerSlot === 3 || r.isFinalResolution);
  const myReview = currentUser ? reviews.find((r) => r.userId === currentUser.id) : undefined;
  const isAdjudicator =
    currentUser?.role === 'adjudicator' || currentUser?.reviewerSlot === 3;
  const isConflict = finding.consensusStatus === 'conflict';
  const showNoteInput = noteExpanded || finding.doctorNote.trim().length > 0;

  return (
    <>
      {(r1 || r2 || r3) && (
        <div className="rounded-lg bg-[var(--bg-subpanel)] border border-[var(--border-main)] px-2.5 py-1.5 space-y-1 text-[10.5px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[var(--text-muted)]">Đánh giá:</span>
            {[
              { label: 'BS 1', rev: r1 },
              { label: 'BS 2', rev: r2 },
            ].map(({ label, rev }) => (
              <span
                key={label}
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-mono ${
                  !rev
                    ? 'bg-[var(--bg-control)] text-[var(--text-muted)] border-[var(--border-main)]'
                    : rev.decision === 'approved'
                      ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                      : 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/30'
                }`}
              >
                {label}: {rev ? (rev.decision === 'approved' ? 'Đồng ý' : 'Không đồng ý') : 'Chờ'}
              </span>
            ))}
            {r3 && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-mono bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/35">
                BS 3 chốt: {r3.decision === 'approved' ? 'Đạt' : 'Không đạt'}
              </span>
            )}
          </div>

          {isConflict && r1 && r2 && (
            <div className="text-[10.5px] text-amber-700 dark:text-amber-300 space-y-0.5 pt-0.5 border-t border-amber-500/20">
              {r1.findingTextSnapshot !== r2.findingTextSnapshot && (
                <p>
                  <span className="font-semibold">BS 1:</span> {r1.findingTextSnapshot} |{' '}
                  <span className="font-semibold">BS 2:</span> {r2.findingTextSnapshot}
                </p>
              )}
              {(r1.note || r2.note) && (
                <p>
                  {r1.note && <span>BS1 note: {r1.note} </span>}
                  {r2.note && <span>· BS2 note: {r2.note}</span>}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      <div
        className="pt-1.5 border-t border-[var(--border-main)] flex items-center gap-1.5"
        onClick={(e) => e.stopPropagation()}
      >
        {isAdjudicator ? (
          <>
            <button
              type="button"
              onClick={() => onReview('approved', true)}
              className={`flex-1 h-7 px-2.5 rounded-lg text-[11px] font-semibold border flex items-center justify-center gap-1 transition-all ${
                r3?.decision === 'approved'
                  ? 'bg-sky-600 text-white border-sky-600'
                  : 'bg-sky-500/15 border-sky-500/45 text-sky-700 dark:text-sky-300 hover:bg-sky-500/25'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Chốt đạt (BS 3)</span>
            </button>
            <button
              type="button"
              onClick={() => onReview('rejected', true)}
              className={`h-7 px-2.5 rounded-lg text-[11px] font-medium border flex items-center justify-center gap-1 transition-all ${
                r3?.decision === 'rejected'
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-[var(--bg-control)] border-[var(--border-main)] text-[var(--text-secondary)] hover:text-rose-600 hover:border-rose-500/40'
              }`}
            >
              <X className="w-3.5 h-3.5" />
              <span>Chốt không đạt</span>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => onReview('approved', false)}
              className={`flex-1 h-7 px-2.5 rounded-lg text-[11px] font-medium border flex items-center justify-center gap-1 transition-all ${
                myReview?.decision === 'approved'
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
              }`}
            >
              <ThumbsUp className="w-3 h-3" />
              <span>{myReview?.decision === 'approved' ? 'Đã đồng ý' : 'Đồng ý'}</span>
            </button>
            <button
              type="button"
              onClick={() => onReview('rejected', false)}
              className={`h-7 px-2.5 rounded-lg text-[11px] font-medium border flex items-center justify-center gap-1 transition-all ${
                myReview?.decision === 'rejected'
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-[var(--bg-control)] border-[var(--border-main)] text-[var(--text-secondary)] hover:text-rose-600 hover:border-rose-500/40'
              }`}
            >
              <ThumbsDown className="w-3 h-3" />
              <span>Không đồng ý</span>
            </button>
          </>
        )}

        <button
          type="button"
          onClick={onToggleNote}
          title="Ghi chú bác sĩ"
          className={`h-7 w-7 rounded-lg border flex items-center justify-center transition-colors shrink-0 ${
            showNoteInput
              ? 'bg-[var(--accent-bg)] border-[var(--accent-border)] text-[var(--accent-text)]'
              : 'bg-[var(--bg-control)] border-[var(--border-main)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <MessageSquareText className="w-3.5 h-3.5" />
        </button>
      </div>

      {showNoteInput && (
        <div onClick={(e) => e.stopPropagation()}>
          <input
            type="text"
            key={`${finding.id}-${finding.doctorNote}`}
            defaultValue={finding.doctorNote}
            onBlur={(e) => {
              if (e.target.value !== finding.doctorNote) {
                onUpdateNote(e.target.value);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === 'Escape') {
                e.currentTarget.blur();
              }
            }}
            placeholder="Ghi chú cho finding này..."
            className="w-full h-8 px-2.5 rounded-md bg-[var(--bg-subpanel)] border border-[var(--border-main)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-sky-500/60"
          />
        </div>
      )}
    </>
  );
}
