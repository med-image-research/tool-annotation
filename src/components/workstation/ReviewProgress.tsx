import { formatCount } from '@/lib/format/numbers';
import type { DatasetStats } from '@/lib/types/cases';

interface ReviewProgressProps {
  completed: number;
  total: number;
  variant?: 'summary' | 'bar';
  label?: string;
  className?: string;
  stats?: Pick<
    DatasetStats,
    | 'totalCases'
    | 'abnormalFindings'
    | 'suspiciousFindings'
    | 'totalBboxes'
    | 'aiBboxes'
  >;
}

export function ReviewProgress({
  completed,
  total,
  variant = 'summary',
  label = 'Tiến độ đánh giá',
  className = '',
  stats,
}: ReviewProgressProps) {
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  const bar = (
    <progress
      aria-label={label}
      value={completed}
      max={Math.max(total, 1)}
      className={`review-progress ${variant === 'bar' ? `h-1 w-full ${className}` : 'h-1.5 w-0 min-w-8 flex-1'}`}
    />
  );
  if (variant === 'bar') return bar;

  const metrics = stats
    ? [
        {
          label: 'Tổng ảnh',
          value: stats.totalCases,
          title: 'Tổng số ảnh (ca chụp) trong dữ liệu',
        },
        {
          label: 'Bất thường',
          value: stats.abnormalFindings + stats.suspiciousFindings,
          title: 'Tổng finding bất thường và nghi ngờ bất thường',
        },
        {
          label: 'BBox bác sĩ',
          value: stats.totalBboxes,
          title: 'Số khung bác sĩ trong dữ liệu đang xem',
        },
        {
          label: 'BBox AI',
          value: stats.aiBboxes,
          title: 'Số BBox dự đoán của các model trong dữ liệu',
        },
      ]
    : [];

  return (
    <div
      className={`w-full min-w-0 max-w-lg space-y-1 tabular-nums text-[var(--text-secondary)] ${className}`}
    >
      <div
        className="flex items-center gap-2.5 text-xs"
        title={`${label} · ${formatCount(completed)}/${formatCount(total)} finding`}
      >
        <span className="whitespace-nowrap">
          <strong className="font-semibold text-[var(--text-primary)]">
            {formatCount(completed)}
          </strong>
          {' / '}
          {formatCount(total)} finding
        </span>
        {bar}
        <span className="font-semibold text-[var(--accent-text)]">
          {percent}%
        </span>
      </div>
      {stats && (
        <dl
          aria-label="Thống kê dữ liệu"
          className="flex flex-wrap items-center justify-between gap-x-2 text-[11px] leading-4"
        >
          {metrics.map(({ label, title, value }) => (
            <div
              key={label}
              title={title}
              className="flex items-baseline gap-1"
            >
              <dt>{label}</dt>
              <dd className="font-semibold text-[var(--text-primary)]">
                {formatCount(value)}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
