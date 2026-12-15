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
    'abnormalFindings' | 'suspiciousFindings' | 'totalBboxes' | 'aiBboxes'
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
      className={`review-progress ${variant === 'bar' ? `h-1 w-full ${className}` : 'h-1.5 min-w-8 flex-1'}`}
    />
  );
  if (variant === 'bar') return bar;

  const metrics = stats
    ? [
        {
          label: 'Finding',
          value: total,
          title: 'Tổng số finding trong dữ liệu',
        },
        {
          label: 'Bất thường',
          value: stats.abnormalFindings + stats.suspiciousFindings,
          title: 'Tổng finding bất thường và nghi ngờ bất thường',
        },
        {
          label: 'BBox bác sĩ',
          value: stats.totalBboxes,
          title: 'Số BBox bác sĩ đang đăng nhập đã lưu, gồm cả bản nháp',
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
      className={`${stats ? 'w-full min-w-0 max-w-xl space-y-1 py-1' : 'min-w-20 max-w-60 flex-1'} ${className}`}
    >
      {stats && (
        <dl
          aria-label="Thống kê dữ liệu"
          className="grid grid-cols-4 divide-x divide-[var(--border-main)]"
        >
          {metrics.map((metric) => (
            <div
              key={metric.label}
              title={metric.title}
              className="flex flex-col items-center gap-0.5 text-center"
            >
              <dt className="text-[10px] leading-3 text-[var(--text-muted)]">
                {metric.label}
              </dt>
              <dd className="text-base font-semibold leading-5 tabular-nums text-[var(--text-primary)]">
                {formatCount(metric.value)}
              </dd>
            </div>
          ))}
        </dl>
      )}
      <div
        className={`flex items-center gap-2 ${stats ? 'mx-auto max-w-md' : ''}`}
        title={`Tiến độ đánh giá: ${formatCount(completed)}/${formatCount(total)} finding đã hoàn tất`}
      >
        {bar}
        <span className="shrink-0 text-xs tabular-nums text-[var(--text-secondary)]">
          {percent}%
        </span>
      </div>
    </div>
  );
}
