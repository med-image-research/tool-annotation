'use client';

import { useState } from 'react';
import {
  ArrowRight,
  Box,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  FileText,
} from 'lucide-react';
import { isAbnormalFocus } from '@/domain/abnormality';
import type { AuthUser, XrayCase } from '@/lib/types';
import type { SelectedBoxRef } from './XrayCanvas';
import { FindingCard } from './findings/FindingCard';
import { RawReportSection } from './findings/RawReportSection';

type FindingAbnormalityFilter = 'all' | 'abnormal' | 'normal';

interface FindingsPanelProps {
  width: number;
  xrayCase: XrayCase;
  currentUser: AuthUser | null;
  activeFindingId: string | null;
  selectedBox: SelectedBoxRef | null;
  hiddenFindingIds: Set<string>;
  soloFindingId: string | null;
  onSelectFinding: (findingId: string) => void;
  onSelectBox: (ref: SelectedBoxRef) => void;
  onStartDrawForFinding: (findingId: string) => void;
  onDeleteBox: (findingId: string, boxIndex: number) => void;
  onResetBoxesToOriginal: (findingId: string) => void;
  onToggleVisibility: (findingId: string) => void;
  onShowAllFindings: () => void;
  onHideAllFindings: () => void;
  onToggleSolo: (findingId: string) => void;
  onEditFindingText: (
    findingId: string,
    findingText: string,
    abnormalityTag: string
  ) => void;
  onReviewFinding: (
    findingId: string,
    decision: 'approved' | 'rejected',
    isFinalResolution?: boolean
  ) => void;
  onUpdateNote: (findingId: string, note: string) => void;
  onVerifyAllAndNext: () => void;
  hasNextCase: boolean;
}

export function FindingsPanel({
  width,
  xrayCase,
  currentUser,
  activeFindingId,
  selectedBox,
  hiddenFindingIds,
  soloFindingId,
  onSelectFinding,
  onSelectBox,
  onStartDrawForFinding,
  onDeleteBox,
  onResetBoxesToOriginal,
  onToggleVisibility,
  onShowAllFindings,
  onHideAllFindings,
  onToggleSolo,
  onEditFindingText,
  onReviewFinding,
  onUpdateNote,
  onVerifyAllAndNext,
  hasNextCase,
}: FindingsPanelProps) {
  const [expandedNotes, setExpandedNotes] = useState<Record<string, boolean>>({});
  const [abnFilter, setAbnFilter] = useState<FindingAbnormalityFilter>('all');
  const [showRawReport, setShowRawReport] = useState(false);

  const findings = xrayCase.findings;
  const verifiedCount = findings.filter((f) => f.verificationStatus === 'verified').length;
  const totalCaseBboxes = findings.reduce((sum, f) => sum + f.boxes.length, 0);
  const abnormalCount = findings.filter((f) => isAbnormalFocus(f.abnormalityStatus)).length;
  const normalCount = findings.filter((f) => f.abnormalityStatus === 'normal').length;

  const filteredFindings = findings.filter((f) => {
    if (abnFilter === 'abnormal') return f.abnormalityStatus !== 'normal';
    if (abnFilter === 'normal') return f.abnormalityStatus === 'normal';
    return true;
  });

  const anyHidden = hiddenFindingIds.size > 0 || soloFindingId !== null;
  const isAdjudicator =
    currentUser?.role === 'adjudicator' || currentUser?.reviewerSlot === 3;

  return (
    <aside
      style={{ width }}
      className="shrink-0 border-l border-[var(--border-main)] bg-[var(--bg-panel)] flex flex-col min-h-0"
    >
      <div className="px-4 py-3 border-b border-[var(--border-main)] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h2 className="text-sm font-semibold text-[var(--text-primary)] truncate">
                Reference Findings
              </h2>
              <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-[var(--accent-bg)] text-[var(--accent-text)] border border-[var(--accent-border)]">
                {verifiedCount}/{findings.length}
              </span>
              <span className="inline-flex items-center gap-1 font-mono text-[11px] px-1.5 py-0.5 rounded bg-[var(--bg-control)] text-[var(--text-primary)] border border-[var(--border-main)]">
                <Box className="w-3 h-3 text-sky-500" />
                {totalCaseBboxes} BBox
              </span>
            </div>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5 truncate">
              Ca <span className="font-mono text-[var(--text-secondary)]">{xrayCase.imageId}</span> · Màu badge trùng màu BBox
            </p>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {anyHidden ? (
              <button
                type="button"
                onClick={onShowAllFindings}
                className="px-2 py-1 rounded text-[11px] font-medium bg-[var(--accent-bg)] text-[var(--accent-text)] border border-[var(--accent-border)] hover:opacity-90 transition-opacity flex items-center gap-1"
              >
                <Eye className="w-3 h-3" />
                Hiện
              </button>
            ) : (
              <button
                type="button"
                onClick={onHideAllFindings}
                className="px-2 py-1 rounded text-[11px] font-medium bg-[var(--bg-control)] text-[var(--text-secondary)] border border-[var(--border-main)] hover:text-[var(--text-primary)] transition-colors flex items-center gap-1"
              >
                <EyeOff className="w-3 h-3" />
                Ẩn hết
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            {[
              { id: 'all' as const, label: `Tất cả (${findings.length})` },
              { id: 'abnormal' as const, label: `Bất thường (${abnormalCount})` },
              { id: 'normal' as const, label: `Bình thường (${normalCount})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setAbnFilter(tab.id)}
                className={`px-2 py-0.5 rounded text-[10.5px] font-medium border transition-colors ${
                  abnFilter === tab.id
                    ? 'bg-[var(--accent-bg)] text-[var(--accent-text)] border-[var(--accent-border)]'
                    : 'bg-[var(--bg-control)] text-[var(--text-secondary)] border-transparent hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowRawReport((v) => !v)}
            className="text-[11px] text-[var(--accent-text)] hover:underline flex items-center gap-1 shrink-0"
          >
            <FileText className="w-3 h-3" />
            <span>Báo cáo gốc</span>
            {showRawReport ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        </div>

        {showRawReport && (
          <RawReportSection
            rawFindingText={xrayCase.rawFindingText}
            rawImpressionText={xrayCase.rawImpressionText}
          />
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {filteredFindings.map((f) => (
          <FindingCard
            key={f.id}
            finding={f}
            currentUser={currentUser}
            isActive={f.id === activeFindingId}
            isHidden={soloFindingId !== null ? soloFindingId !== f.id : hiddenFindingIds.has(f.id)}
            isSolo={soloFindingId === f.id}
            noteExpanded={Boolean(expandedNotes[f.id])}
            selectedBox={selectedBox}
            onSelect={() => onSelectFinding(f.id)}
            onSelectBox={onSelectBox}
            onStartDraw={() => onStartDrawForFinding(f.id)}
            onDeleteBox={(boxIdx) => onDeleteBox(f.id, boxIdx)}
            onResetOriginal={() => onResetBoxesToOriginal(f.id)}
            onToggleVisibility={() => onToggleVisibility(f.id)}
            onToggleSolo={() => onToggleSolo(f.id)}
            onEditFindingText={(text, tag) => onEditFindingText(f.id, text, tag)}
            onReview={(decision, isFinal) => onReviewFinding(f.id, decision, isFinal)}
            onToggleNote={() =>
              setExpandedNotes((prev) => ({ ...prev, [f.id]: !prev[f.id] }))
            }
            onUpdateNote={(note) => onUpdateNote(f.id, note)}
          />
        ))}
      </div>

      <div className="p-3 border-t border-[var(--border-main)] bg-[var(--bg-subpanel)]">
        <button
          type="button"
          onClick={onVerifyAllAndNext}
          className="w-full h-10 px-4 rounded-xl bg-sky-600 hover:bg-sky-500 active:bg-sky-700 text-white font-semibold text-xs flex items-center justify-center gap-2 transition-colors shadow-sm"
        >
          <CheckCheck className="w-4 h-4" />
          <span>
            {isAdjudicator
              ? hasNextCase
                ? 'Chốt tất cả (BS 3) & Sang ca tiếp'
                : 'Chốt tất cả (BS 3)'
              : hasNextCase
                ? 'Đồng ý tất cả & Sang ca tiếp'
                : 'Đồng ý tất cả'}
          </span>
          {hasNextCase && <ArrowRight className="w-4 h-4" />}
        </button>
        <p className="mt-1.5 text-center text-[10px] text-[var(--text-muted)]">
          Phím tắt nhanh: <kbd className="font-mono">Ctrl + Enter</kbd>
        </p>
      </div>
    </aside>
  );
}
