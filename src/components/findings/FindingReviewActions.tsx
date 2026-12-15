'use client';

import { ThumbsDown, ThumbsUp } from 'lucide-react';
import type { FindingReview } from '@/lib/types/findings';

interface FindingReviewActionsProps {
  decision?: FindingReview['decision'];
  onApprove: () => void;
  onReject: () => void;
}

export function FindingReviewActions({
  decision,
  onApprove,
  onReject,
}: FindingReviewActionsProps) {
  const approvalClass =
    decision === 'approved'
      ? 'bg-emerald-700 text-white border-emerald-600'
      : 'bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20';

  return (
    <>
      <button
        type="button"
        onClick={onApprove}
        className={`flex-1 h-10 px-2.5 rounded-lg text-xs font-medium border flex items-center justify-center gap-1 transition-all ${approvalClass}`}
      >
        <ThumbsUp className="size-3" />
        <span>Xác nhận</span>
      </button>
      <button
        type="button"
        disabled={decision === 'rejected'}
        onClick={onReject}
        title="Đánh dấu finding này không đúng (bấm Mở lại để sửa nếu muốn hủy)"
        className={`h-10 px-2.5 rounded-lg text-xs font-medium border flex items-center justify-center gap-1 transition-all ${
          decision === 'rejected'
            ? 'bg-rose-600 text-white border-rose-600 cursor-default'
            : 'bg-[var(--bg-control)] border-[var(--border-main)] text-[var(--text-secondary)] hover:text-rose-600 hover:border-rose-500/40'
        }`}
      >
        <ThumbsDown className="size-3" />
        <span>Không đồng ý</span>
      </button>
    </>
  );
}
