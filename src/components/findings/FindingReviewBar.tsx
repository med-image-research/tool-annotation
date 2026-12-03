'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  MessageSquareText,
  XCircle,
} from 'lucide-react';
import { isFindingMissingRequiredBoxes } from '@/domain/finding-review';
import { isAdjudicatorUser } from '@/domain/consensus';
import type { AuthUser, FindingReview, ReferenceFinding } from '@/lib/types';
import { FindingReviewActions } from './FindingReviewActions';
import { FindingReviewComparison } from './FindingReviewComparison';

interface FindingReviewBarProps {
  finding: ReferenceFinding;
  currentUser: AuthUser | null;
  noteExpanded: boolean;
  showReopenAction?: boolean;
  onReview: (decision: 'approved' | 'rejected' | 'draft', isFinalResolution?: boolean) => void;
  onAdoptReview: (review: FindingReview) => void;
  onToggleNote: () => void;
  onUpdateNote: (note: string) => void;
}

export function FindingReviewBar({
  finding,
  currentUser,
  noteExpanded,
  showReopenAction = true,
  onReview,
  onAdoptReview,
  onToggleNote,
  onUpdateNote,
}: FindingReviewBarProps) {
  const [overrideAgreed, setOverrideAgreed] = useState(false);
  const [bboxWarning, setBboxWarning] = useState(false);

  const reviews = finding.reviews ?? [];
  const r1 = reviews.find((r) => r.reviewerSlot === 1);
  const r2 = reviews.find((r) => r.reviewerSlot === 2);
  const r3 = reviews.find((r) => r.reviewerSlot === 3 || r.isFinalResolution);
  const myReview = currentUser ? reviews.find((r) => r.userId === currentUser.id) : undefined;
  const isAdjudicator = isAdjudicatorUser(currentUser);
  const isConflict = finding.consensusStatus === 'conflict';
  const isAgreed = finding.consensusStatus === 'agreed';
  const showNoteInput = noteExpanded || finding.doctorNote.trim().length > 0;
  const missingBboxForAbnormal = isFindingMissingRequiredBoxes(finding);
  const viewerReview = isAdjudicator ? r3 : myReview;
  const isViewerRejected = viewerReview?.decision === 'rejected';

  const handleConfirmApproved = (isFinal: boolean) => {
    if (missingBboxForAbnormal) {
      setBboxWarning(true);
      return;
    }
    setBboxWarning(false);
    onReview('approved', isFinal);
  };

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
        <FindingReviewComparison r1={r1} r2={r2} onAdoptReview={onAdoptReview} />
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
                {label}:{' '}
                {rev && rev.decision !== 'draft'
                  ? rev.decision === 'approved'
                    ? 'Xác nhận'
                    : 'Không đồng ý'
                  : 'Chờ'}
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

      {isViewerRejected && showReopenAction && (
        <div
          className="pt-1.5 border-t border-[var(--border-main)] flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]"
          onClick={(e) => e.stopPropagation()}
        >
          <span className="italic">Không đồng ý</span>
          <button
            type="button"
            onClick={() => onReview('draft', isAdjudicator)}
            className="px-2 py-0.5 rounded bg-[var(--bg-control)] border border-[var(--border-main)] text-[10.5px] font-medium text-[var(--accent-text)] hover:border-[var(--accent-border)] transition-colors shrink-0"
          >
            Mở lại để sửa
          </button>
        </div>
      )}

      {(!isAdjudicator || !isAgreed || overrideAgreed) && (
        <div
          className="pt-1.5 border-t border-[var(--border-main)] flex items-center gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          <FindingReviewActions
            isAdjudicator={isAdjudicator}
            decision={viewerReview?.decision}
            onApprove={() => handleConfirmApproved(isAdjudicator)}
            onReject={() => {
              setBboxWarning(false);
              onReview('rejected', isAdjudicator);
            }}
          />
          {isAdjudicator && (agreedApproved || agreedRejected) && (
            <button
              type="button"
              onClick={() => setOverrideAgreed(false)}
              className="h-7 px-2 rounded-lg text-[11px] bg-[var(--bg-control)] border border-[var(--border-main)] text-[var(--text-muted)]"
            >
              Đóng
            </button>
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

      {bboxWarning && missingBboxForAbnormal && (
        <div
          className="rounded-lg bg-amber-500/12 border border-amber-500/35 px-2.5 py-1.5 flex items-start gap-1.5 text-[11px] text-amber-800 dark:text-amber-300"
          onClick={(e) => e.stopPropagation()}
        >
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>
            Ca bất thường chưa có BBox ground-truth. Hãy bấm <strong>Dùng</strong> hoặc kéo/vẽ BBox trước khi xác nhận (hoặc chọn <strong>Không đồng ý</strong> nếu mô tả sai).
          </span>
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
