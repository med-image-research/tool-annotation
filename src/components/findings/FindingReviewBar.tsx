'use client';

import { useState } from 'react';
import {
  CheckCircle2,
  MessageSquareText,
  ShieldCheck,
  ThumbsDown,
  ThumbsUp,
  X,
  XCircle,
} from 'lucide-react';
import { isAdjudicatorUser } from '@/domain/consensus';
import type { AuthUser, FindingReview, ReferenceFinding } from '@/lib/types';

interface FindingReviewBarProps {
  finding: ReferenceFinding;
  currentUser: AuthUser | null;
  noteExpanded: boolean;
  onReview: (decision: 'approved' | 'rejected', isFinalResolution?: boolean) => void;
  onAdoptReview: (review: FindingReview) => void;
  onToggleNote: () => void;
  onUpdateNote: (note: string) => void;
}

export function FindingReviewBar({
  finding,
  currentUser,
  noteExpanded,
  onReview,
  onAdoptReview,
  onToggleNote,
  onUpdateNote,
}: FindingReviewBarProps) {
  const [overrideAgreed, setOverrideAgreed] = useState(false);

  const reviews = finding.reviews ?? [];
  const r1 = reviews.find((r) => r.reviewerSlot === 1);
  const r2 = reviews.find((r) => r.reviewerSlot === 2);
  const r3 = reviews.find((r) => r.reviewerSlot === 3 || r.isFinalResolution);
  const myReview = currentUser ? reviews.find((r) => r.userId === currentUser.id) : undefined;
  const isAdjudicator = isAdjudicatorUser(currentUser);
  const isConflict = finding.consensusStatus === 'conflict';
  const isAgreed = finding.consensusStatus === 'agreed';
  const showNoteInput = noteExpanded || finding.doctorNote.trim().length > 0;

  const agreedApproved = isAgreed && r1?.decision === 'approved';
  const agreedRejected = isAgreed && r1?.decision === 'rejected';

  return (
    <>
      {isAdjudicator && isAgreed && !overrideAgreed && (
        <div
          className={`rounded-lg border px-2.5 py-2 flex items-center justify-between gap-2 text-[11px] ${
            agreedRejected
              ? 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
              : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            {agreedRejected ? (
              <XCircle className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="font-medium truncate">
              {agreedRejected ? 'BS 1 & BS 2: Không đồng ý' : 'BS 1 & BS 2: Đồng ý'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setOverrideAgreed(true)}
            className="text-[10.5px] font-medium underline opacity-80 hover:opacity-100 shrink-0"
          >
            Ghi đè
          </button>
        </div>
      )}

      {isAdjudicator && isConflict && r1 && r2 && (
        <div
          className="rounded-xl bg-amber-500/8 border border-amber-500/35 p-2.5 space-y-2 text-[11px]"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="font-semibold text-amber-700 dark:text-amber-300 flex items-center justify-between">
            <span>So sánh quan điểm BS 1 &amp; BS 2</span>
            <span className="text-[10px] font-normal opacity-80">Chọn phương án chốt</span>
          </div>

          <div className="grid grid-cols-1 gap-1.5">
            {[
              { slotLabel: 'Bác sĩ 1', rev: r1 },
              { slotLabel: 'Bác sĩ 2', rev: r2 },
            ].map(({ slotLabel, rev }) => {
              const approved = rev.decision === 'approved';
              return (
                <div
                  key={rev.userId}
                  className="rounded-lg bg-[var(--bg-panel)] border border-[var(--border-main)] p-2 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {slotLabel}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono border ${
                          approved
                            ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                            : 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/30'
                        }`}
                      >
                        {approved ? 'Đồng ý' : 'Không đồng ý'}
                      </span>
                      <span className="font-mono text-[10px] text-[var(--text-muted)]">
                        {rev.boxesSnapshot.length} BBox
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onAdoptReview(rev)}
                      className="px-2 py-0.5 rounded-md text-[10.5px] font-semibold bg-sky-600 hover:bg-sky-500 text-white transition-colors"
                    >
                      Chọn theo {slotLabel === 'Bác sĩ 1' ? 'BS 1' : 'BS 2'}
                    </button>
                  </div>

                  {r1.findingTextSnapshot !== r2.findingTextSnapshot && (
                    <p className="text-[var(--text-secondary)] leading-snug">
                      {rev.findingTextSnapshot}
                    </p>
                  )}
                  {r1.abnormalityTagSnapshot !== r2.abnormalityTagSnapshot && (
                    <p className="text-[10px] font-mono text-[var(--text-muted)]">
                      Nhãn: {rev.abnormalityTagSnapshot}
                    </p>
                  )}
                  {rev.note && (
                    <p className="text-[10.5px] text-[var(--text-muted)] italic">
                      Ghi chú: {rev.note}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {(!isAdjudicator || (!isAgreed && !isConflict)) && (r1 || r2 || r3) && (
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
        </div>
      )}

      {(!isAdjudicator || !isAgreed || overrideAgreed) && (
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
              {agreedApproved || agreedRejected ? (
                <button
                  type="button"
                  onClick={() => setOverrideAgreed(false)}
                  className="h-7 px-2 rounded-lg text-[11px] bg-[var(--bg-control)] border border-[var(--border-main)] text-[var(--text-muted)]"
                >
                  Đóng
                </button>
              ) : null}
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
      )}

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
