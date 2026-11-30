'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Box,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Eye,
  EyeOff,
  FileText,
  MessageSquareText,
  Pencil,
  RotateCcw,
  ShieldCheck,
  SquarePlus,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import { getFindingColor } from '@/lib/colors';
import { boxesEqual } from '@/lib/csv';
import type {
  AbnormalityStatus,
  AuthUser,
  ReferenceFinding,
  XrayCase,
} from '@/lib/types';
import type { SelectedBoxRef } from './XrayCanvas';

type FindingAbnormalityFilter = 'all' | 'abnormal' | 'normal';

const ABNORMALITY_OPTIONS = [
  'BẤT THƯỜNG',
  'BÌNH THƯỜNG',
  'BẤT THƯỜNG - NGHI NGỜ',
  'CHƯA RÕ',
  'KHÁC',
];

function getAbnormalityBadgeStyle(status: AbnormalityStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'abnormal':
      return {
        label: 'Bất thường',
        className:
          'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/40 font-semibold',
      };
    case 'suspicious':
      return {
        label: 'Nghi ngờ BT',
        className:
          'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40 font-semibold',
      };
    case 'uncertain':
      return {
        label: 'Chưa rõ',
        className:
          'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/35 font-medium',
      };
    case 'normal':
      return {
        label: 'Bình thường',
        className:
          'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 font-medium',
      };
    default:
      return {
        label: 'Khác',
        className:
          'bg-[var(--bg-control)] text-[var(--text-secondary)] border-[var(--border-main)]',
      };
  }
}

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

interface FindingCardProps {
  finding: ReferenceFinding;
  currentUser: AuthUser | null;
  isActive: boolean;
  isHidden: boolean;
  isSolo: boolean;
  noteExpanded: boolean;
  selectedBox: SelectedBoxRef | null;
  onSelect: () => void;
  onSelectBox: (ref: SelectedBoxRef) => void;
  onStartDraw: () => void;
  onDeleteBox: (boxIndex: number) => void;
  onResetOriginal: () => void;
  onToggleVisibility: () => void;
  onToggleSolo: () => void;
  onEditFindingText: (findingText: string, abnormalityTag: string) => void;
  onReview: (decision: 'approved' | 'rejected', isFinalResolution?: boolean) => void;
  onToggleNote: () => void;
  onUpdateNote: (note: string) => void;
}

function FindingCard({
  finding,
  currentUser,
  isActive,
  isHidden,
  isSolo,
  noteExpanded,
  selectedBox,
  onSelect,
  onSelectBox,
  onStartDraw,
  onDeleteBox,
  onResetOriginal,
  onToggleVisibility,
  onToggleSolo,
  onEditFindingText,
  onReview,
  onToggleNote,
  onUpdateNote,
}: FindingCardProps) {
  const [editing, setEditing] = useState(false);
  const [draftText, setDraftText] = useState(finding.findingText);
  const [draftTag, setDraftTag] = useState(finding.abnormalityTag);

  const color = getFindingColor(finding.rfIndex);
  const isModifiedBoxes = !boxesEqual(finding.boxes, finding.originalBoxes);
  const isModifiedText =
    finding.originalFindingText &&
    finding.findingText.trim() !== finding.originalFindingText.trim();
  const isVerified = finding.verificationStatus === 'verified';
  const isConflict = finding.consensusStatus === 'conflict';
  const isResolved = finding.consensusStatus === 'resolved';
  const hasNote = finding.doctorNote.trim().length > 0;
  const showNoteInput = noteExpanded || hasNote;

  const abnBadge = getAbnormalityBadgeStyle(finding.abnormalityStatus);
  const isAbnormalFocus =
    finding.abnormalityStatus === 'abnormal' ||
    finding.abnormalityStatus === 'suspicious';

  const reviews = finding.reviews ?? [];
  const r1 = reviews.find((r) => r.reviewerSlot === 1);
  const r2 = reviews.find((r) => r.reviewerSlot === 2);
  const r3 = reviews.find((r) => r.reviewerSlot === 3 || r.isFinalResolution);
  const myReview = currentUser
    ? reviews.find((r) => r.userId === currentUser.id)
    : undefined;
  const isAdjudicator =
    currentUser?.role === 'adjudicator' || currentUser?.reviewerSlot === 3;

  const openEditor = () => {
    setDraftText(finding.findingText);
    setDraftTag(finding.abnormalityTag);
    setEditing(true);
  };

  const saveEditor = () => {
    const trimmed = draftText.trim();
    if (trimmed) {
      onEditFindingText(trimmed, draftTag);
    }
    setEditing(false);
  };

  return (
    <div
      onClick={onSelect}
      className={`rounded-xl border transition-all cursor-pointer overflow-hidden ${
        isConflict
          ? 'bg-amber-500/5 border-amber-500/55 shadow-sm'
          : isActive
            ? 'bg-[var(--bg-card-active)] border-[var(--accent-border)] shadow-sm'
            : isAbnormalFocus
              ? 'bg-[var(--bg-card)] border-rose-500/30 hover:border-rose-500/55'
              : 'bg-[var(--bg-card)] border-[var(--border-main)] hover:border-[var(--border-strong)]'
      } ${isHidden ? 'opacity-65' : ''}`}
    >
      <div className="flex">
        <div
          className="w-1.5 shrink-0"
          style={{
            backgroundColor: isAbnormalFocus ? color.hex : '#10b981',
            opacity: isAbnormalFocus ? 1 : 0.45,
          }}
        />

        <div className="flex-1 p-3 min-w-0 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center flex-wrap gap-1.5 min-w-0">
              <span
                className="px-1.5 py-0.5 rounded font-mono text-[11px] font-bold shrink-0 text-white"
                style={{ backgroundColor: color.hex }}
              >
                {finding.rfLabel}
              </span>

              <span
                className={`px-1.5 py-0.5 rounded text-[10px] border shrink-0 ${abnBadge.className}`}
              >
                {abnBadge.label}
              </span>

              {isConflict && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-500/18 text-amber-700 dark:text-amber-300 border border-amber-500/45 shrink-0">
                  <AlertTriangle className="w-2.5 h-2.5" />
                  Trái ý kiến
                </span>
              )}

              {isResolved && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/40 shrink-0">
                  <ShieldCheck className="w-2.5 h-2.5" />
                  BS 3 chốt
                </span>
              )}

              {isVerified && !isResolved && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35 shrink-0">
                  <Check className="w-2.5 h-2.5" />
                  Đã duyệt
                </span>
              )}

              {isModifiedText && (
                <span className="px-1.5 py-0.5 rounded text-[10px] bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30 shrink-0">
                  Đã sửa text
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={openEditor}
                title="Chỉnh sửa nội dung Finding & nhãn"
                className="p-1.5 rounded-md border bg-[var(--bg-control)] border-[var(--border-main)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={onToggleSolo}
                title={isSolo ? 'Tắt chế độ chỉ xem finding này' : 'Chỉ hiện BBox của riêng finding này'}
                className={`p-1.5 rounded-md border transition-colors ${
                  isSolo
                    ? 'bg-[var(--accent-bg)] border-[var(--accent-border)] text-[var(--accent-text)]'
                    : 'bg-[var(--bg-control)] border-[var(--border-main)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Crosshair className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={onToggleVisibility}
                title={isHidden ? 'Hiện BBox của finding này' : 'Ẩn BBox của finding này'}
                className={`p-1.5 rounded-md border transition-colors ${
                  isHidden
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-600 dark:text-amber-300'
                    : 'bg-[var(--bg-control)] border-[var(--border-main)] text-[var(--text-primary)]'
                }`}
              >
                {isHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {editing ? (
            <div className="space-y-2 pt-1" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center gap-2">
                <select
                  value={draftTag}
                  onChange={(e) => setDraftTag(e.target.value)}
                  className="h-7 px-2 rounded-md bg-[var(--bg-subpanel)] border border-[var(--border-main)] text-[11px] font-medium text-[var(--text-primary)] focus:outline-none focus:border-sky-500"
                >
                  {ABNORMALITY_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
                {isModifiedText && (
                  <button
                    type="button"
                    onClick={() => setDraftText(finding.originalFindingText)}
                    className="text-[11px] text-[var(--accent-text)] hover:underline flex items-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Khôi phục câu gốc
                  </button>
                )}
              </div>

              <textarea
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                rows={2}
                className="w-full p-2 rounded-lg bg-[var(--bg-subpanel)] border border-[var(--border-strong)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-sky-500 resize-y"
              />

              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="px-2.5 py-1 rounded-md text-[11px] bg-[var(--bg-control)] text-[var(--text-secondary)] border border-[var(--border-main)]"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={saveEditor}
                  className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-sky-600 text-white hover:bg-sky-500"
                >
                  Lưu chỉnh sửa
                </button>
              </div>
            </div>
          ) : (
            <p className="text-[13px] leading-snug font-medium text-[var(--text-primary)]">
              {finding.findingText}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
            {finding.boxes.length === 0 ? (
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] border ${
                  isAbnormalFocus
                    ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30'
                    : 'bg-[var(--bg-control)] text-[var(--text-muted)] border-[var(--border-main)]'
                }`}
              >
                {isAbnormalFocus ? '0 BBox — Chờ model / vẽ tay' : '0 BBox'}
              </span>
            ) : (
              finding.boxes.map((b, bIdx) => {
                const boxSelected =
                  selectedBox?.findingId === finding.id && selectedBox?.boxIndex === bIdx;
                const score = finding.boxScores?.[bIdx];
                const scorePct =
                  score !== null && score !== undefined
                    ? `${Math.round(score * 100)}%`
                    : null;

                return (
                  <div
                    key={bIdx}
                    className={`inline-flex items-center rounded-md border text-[11px] font-mono transition-colors ${
                      boxSelected
                        ? 'bg-[var(--accent-bg)] border-[var(--accent-border)] text-[var(--accent-text)]'
                        : 'bg-[var(--bg-control)] border-[var(--border-main)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelect();
                        onSelectBox({ findingId: finding.id, boxIndex: bIdx });
                      }}
                      title={`[${b.map((n) => n.toFixed(3)).join(', ')}]`}
                      className="px-2 py-0.5 flex items-center gap-1.5"
                    >
                      <span
                        className="w-2 h-2 rounded-xs"
                        style={{ backgroundColor: color.hex }}
                      />
                      <span>Box {bIdx + 1}</span>
                      {scorePct && (
                        <span className="px-1 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[10px] font-semibold">
                          {scorePct}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteBox(bIdx)}
                      title="Xóa box này"
                      className="pr-1.5 pl-0.5 py-0.5 text-[var(--text-muted)] hover:text-rose-500"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                );
              })
            )}

            <button
              type="button"
              onClick={onStartDraw}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-[var(--accent-bg)] text-[var(--accent-text)] border border-[var(--accent-border)] hover:opacity-90 transition-opacity"
            >
              <SquarePlus className="w-3 h-3" />
              Vẽ box
            </button>

            {isModifiedBoxes && (
              <button
                type="button"
                onClick={onResetOriginal}
                title="Khôi phục về BBox gốc"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-[var(--bg-control)] text-[var(--text-secondary)] border border-[var(--border-main)] hover:text-[var(--text-primary)] transition-colors"
              >
                <RotateCcw className="w-3 h-3" />
                Box gốc
              </button>
            )}
          </div>

          {(r1 || r2 || r3) && (
            <div className="rounded-lg bg-[var(--bg-subpanel)] border border-[var(--border-main)] px-2.5 py-1.5 space-y-1 text-[10.5px]">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[var(--text-muted)]">Đánh giá:</span>
                {[
                  { label: 'BS 1', rev: r1 },
                  { label: 'BS 2', rev: r2 },
                ].map(({ label, rev }) => (
                  <span
                    key={label}
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-mono ${
                      !rev
                        ? 'bg-[var(--bg-control)] text-[var(--text-muted)] border-[var(--border-main)]'
                        : rev.decision === 'approved'
                          ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                          : 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/30'
                    }`}
                  >
                    {label}: {rev ? (rev.decision === 'approved' ? 'Đồng ý' : 'Không đồng ý') : 'Chờ'}
                  </span>
                ))}
                {r3 && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-mono bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/35">
                    BS 3 chốt: {r3.decision === 'approved' ? 'Đạt' : 'Không đạt'}
                  </span>
                )}
              </div>

              {isConflict && r1 && r2 && (
                <div className="text-[10.5px] text-amber-700 dark:text-amber-300 space-y-0.5 pt-0.5 border-t border-amber-500/20">
                  {r1.findingTextSnapshot !== r2.findingTextSnapshot && (
                    <p>
                      <span className="font-semibold">BS 1:</span> {r1.findingTextSnapshot} |{' '}
                      <span className="font-semibold">BS 2:</span> {r2.findingTextSnapshot}
                    </p>
                  )}
                  {(r1.note || r2.note) && (
                    <p>
                      {r1.note && <span>BS1 note: {r1.note} </span>}
                      {r2.note && <span>· BS2 note: {r2.note}</span>}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          <div
            className="pt-1.5 border-t border-[var(--border-main)] flex items-center gap-1.5"
            onClick={(e) => e.stopPropagation()}
          >
            {isAdjudicator ? (
              <>
                <button
                  type="button"
                  onClick={() => onReview('approved', true)}
                  className={`flex-1 h-7 px-2.5 rounded-lg text-[11px] font-semibold border flex items-center justify-center gap-1 transition-all ${
                    r3?.decision === 'approved'
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'bg-sky-500/15 border-sky-500/45 text-sky-700 dark:text-sky-300 hover:bg-sky-500/25'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Chốt đạt (BS 3)</span>
                </button>
                <button
                  type="button"
                  onClick={() => onReview('rejected', true)}
                  className={`h-7 px-2.5 rounded-lg text-[11px] font-medium border flex items-center justify-center gap-1 transition-all ${
                    r3?.decision === 'rejected'
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-[var(--bg-control)] border-[var(--border-main)] text-[var(--text-secondary)] hover:text-rose-600 hover:border-rose-500/40'
                  }`}
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Chốt không đạt</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onReview('approved', false)}
                  className={`flex-1 h-7 px-2.5 rounded-lg text-[11px] font-medium border flex items-center justify-center gap-1 transition-all ${
                    myReview?.decision === 'approved'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
                  }`}
                >
                  <ThumbsUp className="w-3 h-3" />
                  <span>{myReview?.decision === 'approved' ? 'Đã đồng ý' : 'Đồng ý'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onReview('rejected', false)}
                  className={`h-7 px-2.5 rounded-lg text-[11px] font-medium border flex items-center justify-center gap-1 transition-all ${
                    myReview?.decision === 'rejected'
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-[var(--bg-control)] border-[var(--border-main)] text-[var(--text-secondary)] hover:text-rose-600 hover:border-rose-500/40'
                  }`}
                >
                  <ThumbsDown className="w-3 h-3" />
                  <span>Không đồng ý</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onToggleNote}
              title="Ghi chú bác sĩ"
              className={`h-7 w-7 rounded-lg border flex items-center justify-center transition-colors shrink-0 ${
                showNoteInput
                  ? 'bg-[var(--accent-bg)] border-[var(--accent-border)] text-[var(--accent-text)]'
                  : 'bg-[var(--bg-control)] border-[var(--border-main)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <MessageSquareText className="w-3.5 h-3.5" />
            </button>
          </div>

          {showNoteInput && (
            <div onClick={(e) => e.stopPropagation()}>
              <input
                type="text"
                key={`${finding.id}-${finding.doctorNote}`}
                defaultValue={finding.doctorNote}
                onBlur={(e) => {
                  if (e.target.value !== finding.doctorNote) {
                    onUpdateNote(e.target.value);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === 'Escape') {
                    e.currentTarget.blur();
                  }
                }}
                placeholder="Ghi chú cho finding này..."
                className="w-full h-8 px-2.5 rounded-md bg-[var(--bg-subpanel)] border border-[var(--border-main)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-sky-500/60"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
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
  const abnormalCount = findings.filter(
    (f) => f.abnormalityStatus === 'abnormal' || f.abnormalityStatus === 'suspicious'
  ).length;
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
            {showRawReport ? (
              <ChevronUp className="w-3 h-3" />
            ) : (
              <ChevronDown className="w-3 h-3" />
            )}
          </button>
        </div>

        {showRawReport && (
          <div className="p-2.5 rounded-lg bg-[var(--bg-subpanel)] border border-[var(--border-main)] text-[11px] space-y-2 max-h-48 overflow-y-auto">
            {xrayCase.rawFindingText && (
              <div>
                <div className="font-semibold text-[var(--text-primary)] mb-0.5">
                  Finding gốc:
                </div>
                <p className="whitespace-pre-line text-[var(--text-secondary)] leading-relaxed">
                  {xrayCase.rawFindingText}
                </p>
              </div>
            )}
            {xrayCase.rawImpressionText && (
              <div className="pt-1.5 border-t border-[var(--border-main)]">
                <div className="font-semibold text-[var(--text-primary)] mb-0.5">
                  Impression gốc:
                </div>
                <p className="whitespace-pre-line text-[var(--text-secondary)] leading-relaxed">
                  {xrayCase.rawImpressionText}
                </p>
              </div>
            )}
          </div>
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
