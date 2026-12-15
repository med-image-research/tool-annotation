'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  MessageSquareText,
  XCircle,
} from 'lucide-react';
import { isFindingMissingRequiredBoxes } from '@/domain/findings/finding-review';
import { isAdjudicatorUser } from '@/domain/findings/consensus';
import type { AuthUser } from '@/lib/types/auth';
import type { FindingReview, ReferenceFinding } from '@/lib/types/findings';
import { FindingReviewActions } from './FindingReviewActions';
import { FindingReviewComparison } from './FindingReviewComparison';
import { TextField } from '../ui/TextField';

interface FindingReviewBarProps {
  finding: ReferenceFinding;
  currentUser: AuthUser | null;
  noteExpanded: boolean;
  showReopenAction?: boolean;
  onReview: (
    decision: 'approved' | 'rejected' | 'draft',
    isFinalResolution?: boolean
  ) => void;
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
  const independentReviews = reviews.filter(
    (review) => review.reviewerSlot !== 3 && !review.isFinalResolution
  );
  const [r1, r2] = independentReviews;
  const r3 = reviews.find((r) => r.reviewerSlot === 3 || r.isFinalResolution);
  const myReview = currentUser
    ? reviews.find((r) => r.userId === currentUser.id)
    : undefined;
  const isAdjudicator = isAdjudicatorUser(currentUser);
  const showReviewActions =
    isAdjudicator || finding.abnormalityStatus === 'normal';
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
              {agreedRejected
                ? 'Các bác sĩ: Không đồng ý'
                : 'Các bác sĩ: Đồng ý'}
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
        <FindingReviewComparison
          r1={r1}
          r2={r2}
          onAdoptReview={onAdoptReview}
        />
      )}

      {isAdjudicator && !isAgreed && !isConflict && reviews.length > 0 && (
        <div className="rounded-lg bg-[var(--bg-subpanel)] border border-[var(--border-main)] px-2.5 py-1.5 space-y-1 text-[10.5px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[var(--text-muted)]">Đánh giá:</span>
            {independentReviews.map((rev) => (
              <span
                key={rev.userId}
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-mono ${
                  !rev
                    ? 'bg-[var(--bg-control)] text-[var(--text-muted)] border-[var(--border-main)]'
                    : rev.decision === 'approved'
                      ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                      : 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/30'
                }`}
              >
                {rev.displayName}:{' '}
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
          {showReviewActions && (
            <FindingReviewActions
              isAdjudicator={isAdjudicator}
              decision={viewerReview?.decision}
              onApprove={() => handleConfirmApproved(isAdjudicator)}
              onReject={() => {
                setBboxWarning(false);
                onReview('rejected', isAdjudicator);
              }}
            />
          )}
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
            title="Nhận xét của bác sĩ"
            aria-label="Nhận xét"
            aria-expanded={showNoteInput}
            className={`rounded-lg border flex items-center justify-center transition-colors shrink-0 ${
              showReviewActions
                ? 'h-7 w-7'
                : 'w-full min-h-11 gap-2 px-3 py-2 text-xs font-medium'
            } ${
              showNoteInput
                ? 'bg-[var(--accent-bg)] border-[var(--accent-border)] text-[var(--accent-text)]'
                : 'bg-[var(--bg-control)] border-[var(--border-main)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <MessageSquareText aria-hidden="true" className="w-4 h-4" />
            {!showReviewActions && <span>Nhận xét</span>}
          </button>
        </div>
      )}

      {!isAdjudicator &&
        finding.abnormalityStatus !== 'normal' &&
        !isViewerRejected && (
          <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
            {myReview?.decision === 'approved'
              ? 'Đã xác nhận. Chỉnh sửa khung sẽ mở lại bản nháp.'
              : finding.boxes.length > 0
                ? `${finding.boxes.length} khung đang lưu nháp. Vẽ đủ các vùng tổn thương rồi hoàn tất ca ở dưới.`
                : 'Vẽ đủ các vùng tổn thương rồi hoàn tất ca ở dưới. Thay đổi tự lưu nháp.'}
          </p>
        )}

      {bboxWarning && missingBboxForAbnormal && (
        <div
          className="rounded-lg bg-amber-500/12 border border-amber-500/35 px-2.5 py-1.5 flex items-start gap-1.5 text-[11px] text-amber-800 dark:text-amber-300"
          onClick={(e) => e.stopPropagation()}
        >
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>
            Finding này cần khung tổn thương. Hãy bấm{' '}
            <strong>Dùng khung</strong> hoặc vẽ khung trước khi xác nhận (hoặc
            chọn <strong>Không đồng ý</strong> nếu mô tả sai).
          </span>
        </div>
      )}

      {showNoteInput && (
        <div onClick={(e) => e.stopPropagation()}>
          <TextField
            as="textarea"
            rows={4}
            name="doctorNote"
            aria-label={`Nhận xét cho ${finding.rfLabel}`}
            aria-describedby={`doctor-note-help-${finding.id}`}
            key={finding.id}
            defaultValue={finding.doctorNote}
            onBlur={(e) => {
              if (e.target.value !== finding.doctorNote) {
                onUpdateNote(e.target.value);
              }
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229)
                return;
              if (e.key === 'Escape') {
                e.currentTarget.blur();
              }
            }}
            placeholder="Nhập nhận xét của bác sĩ..."
          />
          <p
            id={`doctor-note-help-${finding.id}`}
            className="mt-1 text-[11px] text-[var(--text-muted)]"
          >
            Enter để xuống dòng. Tự lưu khi rời ô.
          </p>
        </div>
      )}
    </>
  );
}
