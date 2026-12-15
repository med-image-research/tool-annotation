'use client';

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  FileText,
} from 'lucide-react';
import { findFindingMissingBoxes } from '@/domain/findings/consensus';
import { deriveViewerCaseSummary } from '@/domain/cases/viewer-summary';
import type { AuthUser } from '@/lib/types/auth';
import type { ModelInference } from '@/lib/types/inferences';
import type { XrayCase } from '@/lib/types/cases';
import type { SelectedBoxRef } from '@/lib/canvas/types';
import { FindingCard } from './FindingCard';
import { RawReportSection } from './RawReportSection';
import { FilterBadge } from '@/components/ui/FilterBadge';

type FindingPanelFilter = 'all' | 'abnormal' | 'normal';

interface FindingsPanelProps {
  readOnly?: boolean;
  width: number;
  xrayCase: XrayCase;
  currentUser: AuthUser | null;
  activeFindingId: string | null;
  selectedBox: SelectedBoxRef | null;
  modelFilter: string;
  deletingFindingId: string | null;
  onSelectFinding: (findingId: string) => void;
  onSelectBox: (ref: SelectedBoxRef) => void;
  onStartDrawForFinding: (findingId: string) => void;
  onDeleteBox: (findingId: string, boxIndex: number) => void;
  onEditFindingText: (
    findingId: string,
    findingText: string,
    abnormalityTag: string
  ) => void;
  onDeleteFinding: (findingId: string) => void;
  onReviewFinding: (
    findingId: string,
    decision: 'approved' | 'rejected' | 'draft',
    isFinalResolution?: boolean
  ) => void;
  onUpdateNote: (findingId: string, note: string) => void;
  onApplyInference: (findingId: string, inference: ModelInference) => void;
  onVerifyAllAndNext: () => void;
  hasNextCase: boolean;
}

export function FindingsPanel({
  readOnly = false,
  width,
  xrayCase,
  currentUser,
  activeFindingId,
  selectedBox,
  modelFilter,
  deletingFindingId,
  onSelectFinding,
  onSelectBox,
  onStartDrawForFinding,
  onDeleteBox,
  onEditFindingText,
  onDeleteFinding,
  onReviewFinding,
  onUpdateNote,
  onApplyInference,
  onVerifyAllAndNext,
  hasNextCase,
}: FindingsPanelProps) {
  const findings = xrayCase.findings;
  const summary = useMemo(
    () => deriveViewerCaseSummary(xrayCase, currentUser),
    [xrayCase, currentUser]
  );

  const [expandedNotes, setExpandedNotes] = useState<Record<string, boolean>>(
    {}
  );
  const [panelFilter, setPanelFilter] = useState<FindingPanelFilter>('all');
  const [showRawReport, setShowRawReport] = useState(false);
  const [verifyAllWarning, setVerifyAllWarning] = useState<string | null>(null);

  const missingAbnormalFinding = useMemo(
    () => findFindingMissingBoxes(findings, currentUser),
    [currentUser, findings]
  );

  const inferencesByFinding = useMemo(() => {
    const map = new Map<string, ModelInference[]>();
    for (const inf of xrayCase.inferences ?? []) {
      if (!inf.findingId) continue;
      const list = map.get(inf.findingId) ?? [];
      list.push(inf);
      map.set(inf.findingId, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.modelName.localeCompare(b.modelName));
    }
    return map;
  }, [xrayCase.inferences]);

  const normalCount = summary.normalFindings;
  const abnormalCount = findings.length - normalCount;

  const filteredFindings = findings.filter((f) => {
    if (panelFilter === 'abnormal') return f.abnormalityStatus !== 'normal';
    if (panelFilter === 'normal') return f.abnormalityStatus === 'normal';
    return true;
  });

  const filterTabs: Array<{ id: FindingPanelFilter; label: string }> = [
    { id: 'all', label: `Tất cả (${findings.length})` },
    { id: 'abnormal', label: `Bất thường (${abnormalCount})` },
    { id: 'normal', label: `Bình thường (${normalCount})` },
  ];

  return (
    <aside
      aria-label="Finding và đánh giá"
      style={{ width }}
      className="shrink-0 border-l border-[var(--border-main)] bg-[var(--bg-panel)] flex flex-col min-h-0"
    >
      <div className="px-4 py-3 border-b border-[var(--border-main)] space-y-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <h2 className="text-sm font-semibold text-[var(--text-primary)] truncate">
              Reference Findings
            </h2>
          </div>
          <div className="mt-0.5 flex items-center justify-between gap-2">
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5 truncate">
              Ca{' '}
              <span className="font-mono text-[var(--text-secondary)]">
                {xrayCase.imageId}
              </span>
            </p>
            <button
              type="button"
              aria-expanded={showRawReport}
              onClick={() => setShowRawReport((v) => !v)}
              className="text-[11px] text-[var(--accent-text)] hover:underline flex items-center gap-1 shrink-0"
            >
              <FileText className="w-3 h-3" />
              <span>Báo cáo gốc</span>
              {showRawReport ? (
                <ChevronUp className="w-3 h-3" />
              ) : (
                <ChevronDown className="w-3 h-3" />
              )}
            </button>
          </div>
        </div>

        <div className="flex items-center flex-wrap gap-1">
          {filterTabs.map((tab) => (
            <FilterBadge
              key={tab.id}
              active={panelFilter === tab.id}
              compact
              onClick={() => setPanelFilter(tab.id)}
            >
              {tab.label}
            </FilterBadge>
          ))}
        </div>

        {showRawReport && (
          <RawReportSection
            rawFindingText={xrayCase.rawFindingText}
            rawImpressionText={xrayCase.rawImpressionText}
          />
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {filteredFindings.length === 0 ? (
          <div className="py-10 px-4 text-center space-y-2">
            <p className="text-xs text-[var(--text-secondary)]">
              Không có finding nào khớp bộ lọc.
            </p>
            {panelFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setPanelFilter('all')}
                className="px-3 py-1 rounded-lg text-xs font-medium bg-[var(--accent-bg)] text-[var(--accent-text)] border border-[var(--accent-border)]"
              >
                Xem toàn bộ {findings.length} finding
              </button>
            )}
          </div>
        ) : (
          filteredFindings.map((f) => (
            <FindingCard
              key={f.id}
              finding={f}
              readOnly={readOnly}
              currentUser={currentUser}
              isActive={f.id === activeFindingId}
              noteExpanded={Boolean(expandedNotes[f.id])}
              selectedBox={selectedBox}
              inferences={inferencesByFinding.get(f.id)}
              modelFilter={modelFilter}
              isDeleting={deletingFindingId === f.id}
              onSelect={() => onSelectFinding(f.id)}
              onSelectBox={onSelectBox}
              onStartDraw={() => onStartDrawForFinding(f.id)}
              onDeleteBox={(boxIdx) => onDeleteBox(f.id, boxIdx)}
              onEditFindingText={(text, tag) =>
                onEditFindingText(f.id, text, tag)
              }
              onDeleteFinding={() => onDeleteFinding(f.id)}
              onReview={(decision, isFinal) =>
                onReviewFinding(f.id, decision, isFinal)
              }
              onToggleNote={() =>
                setExpandedNotes((prev) => ({ ...prev, [f.id]: !prev[f.id] }))
              }
              onUpdateNote={(note) => onUpdateNote(f.id, note)}
              onApplyInference={(inf) => onApplyInference(f.id, inf)}
            />
          ))
        )}
      </div>

      {!readOnly && (
        <div className="p-3 border-t border-[var(--border-main)] bg-[var(--bg-subpanel)]">
          <>
            {verifyAllWarning && missingAbnormalFinding && (
              <div className="mb-2 rounded-lg bg-amber-500/12 border border-amber-500/35 px-2.5 py-1.5 flex items-start gap-1.5 text-[11px] text-amber-800 dark:text-amber-300">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{verifyAllWarning}</span>
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                if (missingAbnormalFinding) {
                  setVerifyAllWarning(
                    `${missingAbnormalFinding.rfLabel} chưa có BBox ground-truth. Hãy chọn Dùng khung / Vẽ khung, hoặc sửa nhãn nếu mô tả chưa đúng.`
                  );
                  onSelectFinding(missingAbnormalFinding.id);
                  return;
                }
                setVerifyAllWarning(null);
                onVerifyAllAndNext();
              }}
              className="w-full h-10 px-4 rounded-xl bg-sky-700 hover:bg-sky-800 active:bg-sky-700 text-white font-semibold text-xs flex items-center justify-center gap-2 transition-colors shadow-sm"
            >
              <CheckCheck className="w-4 h-4" />
              <span>
                {hasNextCase ? 'Hoàn tất ca & Sang ca tiếp' : 'Hoàn tất ca'}
              </span>
              {hasNextCase && <ArrowRight className="w-4 h-4" />}
            </button>
            <p className="mt-1.5 text-center text-[10px] text-[var(--text-muted)]">
              Xác nhận đã vẽ đủ khung.{' '}
              <kbd className="font-mono">Ctrl + Enter</kbd>
            </p>
          </>
        </div>
      )}
    </aside>
  );
}
