'use client';

import { useState } from 'react';
import { AlertTriangle, MessageSquareText } from 'lucide-react';
import { isFindingMissingRequiredBoxes } from '@/domain/findings/finding-review';
import type { AuthUser } from '@/lib/types/auth';
import type { ReferenceFinding } from '@/lib/types/findings';
import { FindingReviewActions } from './FindingReviewActions';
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
  onToggleNote: () => void;
  onUpdateNote: (note: string) => void;
}

export function FindingReviewBar({
  finding,
  currentUser,
  noteExpanded,
  showReopenAction = true,
  onReview,
  onToggleNote,
  onUpdateNote,
}: FindingReviewBarProps) {
  const [bboxWarning, setBboxWarning] = useState(false);

  const reviews = finding.reviews ?? [];
  const myReview = currentUser
    ? reviews.find((r) => r.userId === currentUser.id)
    : undefined;
  const showReviewActions = finding.abnormalityStatus === 'normal';
  const showNoteInput = noteExpanded || finding.doctorNote.trim().length > 0;
  const missingBboxForAbnormal = isFindingMissingRequiredBoxes(finding);
  const isViewerRejected = myReview?.decision === 'rejected';

  const handleConfirmApproved = (isFinal: boolean) => {
    if (missingBboxForAbnormal) {
      setBboxWarning(true);
      return;
    }
    setBboxWarning(false);
    onReview('approved', isFinal);
  };

  return (
    <>
      {isViewerRejected && showReopenAction && (
        <div
          className="pt-1.5 border-t border-[var(--border-main)] flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]"
          onClick={(e) => e.stopPropagation()}
        >
          <span className="italic">Không đồng ý</span>
          <button
            type="button"
            onClick={() => onReview('draft')}
            className="px-2 py-0.5 rounded bg-[var(--bg-control)] border border-[var(--border-main)] text-[10.5px] font-medium text-[var(--accent-text)] hover:border-[var(--accent-border)] transition-colors shrink-0"
          >
            Mở lại để sửa
          </button>
        </div>
      )}

      <div
        className="pt-1.5 border-t border-[var(--border-main)] flex items-center gap-1.5"
        onClick={(e) => e.stopPropagation()}
      >
        {showReviewActions && (
          <FindingReviewActions
            decision={myReview?.decision}
            onApprove={() => handleConfirmApproved(false)}
            onReject={() => {
              setBboxWarning(false);
              onReview('rejected');
            }}
          />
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

      {finding.abnormalityStatus !== 'normal' && !isViewerRejected && (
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
