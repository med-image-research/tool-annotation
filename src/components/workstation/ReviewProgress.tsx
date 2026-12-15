import { formatCount } from '@/lib/format/numbers';

interface ReviewProgressProps {
  verified: number;
  total: number;
}

export function ReviewProgress({ verified, total }: ReviewProgressProps) {
  const percent = total > 0 ? Math.round((verified / total) * 100) : 0;

  return (
    <div
      className="flex min-w-20 max-w-60 flex-1 items-center gap-2"
      title={`Tiến độ toàn bộ dữ liệu: ${formatCount(verified)}/${formatCount(total)} finding đã xác nhận`}
    >
      <progress
        aria-label="Tiến độ xác nhận toàn bộ dữ liệu"
        value={verified}
        max={Math.max(total, 1)}
        className="review-progress h-1.5 min-w-8 flex-1"
      />
      <span className="text-xs tabular-nums text-[var(--text-secondary)]">
        {percent}%
      </span>
      <span className="hidden text-[11px] tabular-nums text-[var(--text-muted)] xl:inline">
        {formatCount(verified)}/{formatCount(total)}
      </span>
    </div>
  );
}
