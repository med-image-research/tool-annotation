'use client';

import type { FindingReview } from '@/lib/types';

interface FindingReviewComparisonProps {
  r1: FindingReview;
  r2: FindingReview;
  onAdoptReview: (review: FindingReview) => void;
}

export function FindingReviewComparison({ r1, r2, onAdoptReview }: FindingReviewComparisonProps) {
  return (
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
  );
}
