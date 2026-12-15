'use client';

import { ShieldCheck, ThumbsDown, ThumbsUp, X } from 'lucide-react';
import type { FindingReview } from '@/lib/types/findings';

interface FindingReviewActionsProps {
  isAdjudicator: boolean;
  decision?: FindingReview['decision'];
  onApprove: () => void;
  onReject: () => void;
}

export function FindingReviewActions({
  isAdjudicator,
  decision,
  onApprove,
  onReject,
}: FindingReviewActionsProps) {
  const ApproveIcon = isAdjudicator ? ShieldCheck : ThumbsUp;
  const RejectIcon = isAdjudicator ? X : ThumbsDown;
  const iconClass = isAdjudicator ? 'w-3.5 h-3.5' : 'w-3 h-3';
  const approvalClass = isAdjudicator
    ? decision === 'approved'
      ? 'bg-sky-700 text-white border-sky-600'
      : 'bg-sky-500/15 border-sky-500/45 text-sky-700 dark:text-sky-300 hover:bg-sky-800/25'
    : decision === 'approved'
      ? 'bg-emerald-700 text-white border-emerald-600'
      : 'bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20';

  return (
    <>
      <button
        type="button"
        onClick={onApprove}
        className={`flex-1 h-10 px-2.5 rounded-lg text-xs ${
          isAdjudicator ? 'font-semibold' : 'font-medium'
        } border flex items-center justify-center gap-1 transition-all ${approvalClass}`}
      >
        <ApproveIcon className={iconClass} />
        <span>{isAdjudicator ? 'Chốt đạt (BS 3)' : 'Xác nhận'}</span>
      </button>
      <button
        type="button"
        disabled={decision === 'rejected'}
        onClick={onReject}
        title={
          isAdjudicator
            ? 'Chốt finding này không đạt (bấm Mở lại để sửa nếu muốn hủy)'
            : 'Đánh dấu finding này không đúng (bấm Mở lại để sửa nếu muốn hủy)'
        }
        className={`h-10 px-2.5 rounded-lg text-xs font-medium border flex items-center justify-center gap-1 transition-all ${
          decision === 'rejected'
            ? 'bg-rose-600 text-white border-rose-600 cursor-default'
            : 'bg-[var(--bg-control)] border-[var(--border-main)] text-[var(--text-secondary)] hover:text-rose-600 hover:border-rose-500/40'
        }`}
      >
        <RejectIcon className={iconClass} />
        <span>{isAdjudicator ? 'Chốt không đạt' : 'Không đồng ý'}</span>
      </button>
    </>
  );
}
