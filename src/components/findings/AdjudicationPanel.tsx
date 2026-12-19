'use client';

import { useId } from 'react';
import {
  AlertTriangle,
  Users,
  Check,
  ClipboardCheck,
  MessageSquareText,
} from 'lucide-react';
import { getGroupDisposition } from '@/domain/findings/adjudication';
import type {
  ReviewComparison,
  ReviewDifference,
} from '@/domain/findings/review-comparison';
import { ReviewOpinionCard } from './ReviewOpinionCard';
import type {
  AdjudicationAction,
  ReferenceFinding,
  FindingReview,
} from '@/lib/types/findings';
import { AbnormalityBadge } from '@/components/ui/AbnormalityBadge';
import { FilterBadge } from '@/components/ui/FilterBadge';

const DIFFERENCES: Record<ReviewDifference, string> = {
  decision: 'quyết định',
  label: 'phân loại',
  text: 'câu chữ',
  count: 'số khung',
  geometry: 'vị trí hoặc kích thước khung',
};

function ComparisonSummary({
  completed,
  differences,
  overlap,
}: ReviewComparison) {
  if (completed < 2) return null;
  const conflict = differences.length > 0;
  const Icon = conflict ? AlertTriangle : Check;
  return (
    <div
      className={`flex items-start gap-2 rounded-lg px-3 py-2 text-xs leading-5 ${conflict ? 'bg-amber-500/10 text-amber-800 dark:text-amber-300' : 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'}`}
    >
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <div>
        <p className="font-semibold">
          {conflict ? 'Trái ý kiến' : `${completed} bác sĩ cùng ý kiến`}
        </p>
        {conflict && (
          <p>
            Khác nhau về {differences.map((key) => DIFFERENCES[key]).join(', ')}
            .
          </p>
        )}
        {overlap !== null && (
          <p title="Diện tích giao chia cho diện tích hợp của hai khung">
            Độ chồng lấp (IoU) {Number((overlap * 100).toFixed(1))}%
          </p>
        )}
      </div>
    </div>
  );
}

interface AdjudicationPanelProps {
  width: number;
  findings: ReferenceFinding[];
  activeFindingId: string | null;
  previewUserId: string | null;
  comparison: ReviewComparison;
  saving: boolean;
  error: string | null;
  onSelectFinding: (id: string) => void;
  onPreview: (review: FindingReview) => void;
  onDecision: (group: FindingReview[], action: AdjudicationAction) => void;
}

export function AdjudicationPanel({
  width,
  findings,
  activeFindingId,
  previewUserId,
  comparison,
  saving,
  error,
  onSelectFinding,
  onPreview,
  onDecision,
}: AdjudicationPanelProps) {
  const previewGroupId = useId();
  const finding =
    findings.find((item) => item.id === activeFindingId) ?? findings[0];
  const { groups } = comparison;
  const resolvedCount = findings.filter(
    (item) => item.consensusStatus === 'resolved'
  ).length;
  return (
    <aside
      aria-label="Duyệt đánh giá reviewer"
      style={{ width }}
      className="shrink-0 flex min-h-0 flex-col border-l border-[var(--border-main)] bg-[var(--bg-panel)]"
    >
      <div className="shrink-0 space-y-3 border-b border-[var(--border-main)] p-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <ClipboardCheck
              aria-hidden="true"
              className="size-4 text-[var(--accent-text)]"
            />
            Đánh giá của reviewer
          </h2>
          <span className="text-xs tabular-nums text-[var(--text-secondary)]">
            {resolvedCount}/{findings.length} đã duyệt
          </span>
        </div>
        <div
          role="group"
          aria-label="Chọn finding để duyệt"
          className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto"
        >
          {findings.map((item) => (
            <FilterBadge
              key={item.id}
              active={item.id === finding?.id}
              onClick={() => onSelectFinding(item.id)}
              tone={item.consensusStatus === 'conflict' ? 'warning' : 'default'}
            >
              <span className="inline-flex items-center gap-1">
                {item.rfLabel}
                {item.consensusStatus === 'conflict' && (
                  <AlertTriangle
                    aria-label="Trái ý kiến"
                    className="size-3 text-amber-600 dark:text-amber-300"
                  />
                )}
                {item.consensusStatus === 'agreed' && (
                  <Users
                    aria-label="Cùng ý kiến"
                    className="size-3 text-emerald-700 dark:text-emerald-300"
                  />
                )}
                {item.consensusStatus === 'resolved' && (
                  <Check aria-label="Đã duyệt" className="size-3" />
                )}
              </span>
            </FilterBadge>
          ))}
        </div>
      </div>
      <div
        key={finding?.id}
        className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4"
      >
        {finding && (
          <div className="space-y-2 pb-1">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-semibold text-[var(--accent-text)]">
                {finding.rfLabel}
              </span>
              <AbnormalityBadge status={finding.abnormalityStatus} />
            </div>
            <p className="text-sm leading-relaxed text-[var(--text-primary)]">
              {finding.originalFindingText || finding.findingText}
            </p>
            <ComparisonSummary {...comparison} />
          </div>
        )}
        {error && (
          <p
            role="alert"
            className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300"
          >
            {error}
          </p>
        )}
        {groups.length === 0 && (
          <div className="rounded-xl border border-dashed border-[var(--border-strong)] px-4 py-10 text-center">
            <MessageSquareText
              aria-hidden="true"
              className="mx-auto mb-3 size-6 text-[var(--text-muted)]"
            />
            <p className="text-sm font-medium text-[var(--text-primary)]">
              Chưa có đánh giá
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
              Annotation của reviewer sẽ xuất hiện tại đây sau khi được lưu.
            </p>
          </div>
        )}
        {finding &&
          groups.map((group, index) => (
            <ReviewOpinionCard
              key={group[0].userId}
              group={group}
              disposition={getGroupDisposition(finding, group)}
              previewGroupId={previewGroupId}
              previewing={group.some(
                (review) => review.userId === previewUserId
              )}
              otherText={
                groups.length === 2 && comparison.differences.includes('text')
                  ? groups[1 - index][0].findingTextSnapshot
                  : undefined
              }
              saving={saving}
              onPreview={onPreview}
              onDecision={onDecision}
            />
          ))}
      </div>
    </aside>
  );
}
