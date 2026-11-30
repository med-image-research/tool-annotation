'use client';

import { memo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Crosshair,
  Eye,
  EyeOff,
  Pencil,
  ShieldCheck,
} from 'lucide-react';
import { isAbnormalFocus } from '@/domain/abnormality';
import { getFindingColor } from '@/lib/colors';
import type { AuthUser, FindingReview, ReferenceFinding } from '@/lib/types';
import type { SelectedBoxRef } from '../XrayCanvas';
import { AbnormalityBadge } from '../ui/AbnormalityBadge';
import { IconButton } from '../ui/IconButton';
import { FindingBoxPills } from './FindingBoxPills';
import { FindingEditor } from './FindingEditor';
import { FindingReviewBar } from './FindingReviewBar';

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
  onAdoptReview: (review: FindingReview) => void;
  onToggleNote: () => void;
  onUpdateNote: (note: string) => void;
}

export const FindingCard = memo(function FindingCard({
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
  onAdoptReview,
  onToggleNote,
  onUpdateNote,
}: FindingCardProps) {
  const [editing, setEditing] = useState(false);
  const color = getFindingColor(finding.rfIndex);
  const abnormal = isAbnormalFocus(finding.abnormalityStatus);
  const isVerified = finding.verificationStatus === 'verified';
  const isConflict = finding.consensusStatus === 'conflict';
  const isResolved = finding.consensusStatus === 'resolved';
  const isModifiedText = Boolean(
    finding.originalFindingText &&
      finding.findingText.trim() !== finding.originalFindingText.trim()
  );

  return (
    <div
      onClick={onSelect}
      className={`rounded-xl border transition-all cursor-pointer overflow-hidden ${
        isConflict
          ? 'bg-amber-500/5 border-amber-500/55 shadow-sm'
          : isActive
            ? 'bg-[var(--bg-card-active)] border-[var(--accent-border)] shadow-sm'
            : abnormal
              ? 'bg-[var(--bg-card)] border-rose-500/30 hover:border-rose-500/55'
              : 'bg-[var(--bg-card)] border-[var(--border-main)] hover:border-[var(--border-strong)]'
      } ${isHidden ? 'opacity-65' : ''}`}
    >
      <div className="flex">
        <div
          className="w-1.5 shrink-0"
          style={{
            backgroundColor: abnormal ? color.hex : '#10b981',
            opacity: abnormal ? 1 : 0.45,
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

              <AbnormalityBadge status={finding.abnormalityStatus} />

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
              <IconButton
                onClick={() => setEditing(true)}
                title="Chỉnh sửa nội dung Finding & nhãn"
              >
                <Pencil className="w-3.5 h-3.5" />
              </IconButton>

              <IconButton
                tone={isSolo ? 'accent' : 'default'}
                onClick={onToggleSolo}
                title={isSolo ? 'Tắt chế độ chỉ xem finding này' : 'Chỉ hiện BBox của riêng finding này'}
              >
                <Crosshair className="w-3.5 h-3.5" />
              </IconButton>

              <IconButton
                tone={isHidden ? 'warning' : 'default'}
                onClick={onToggleVisibility}
                title={isHidden ? 'Hiện BBox của finding này' : 'Ẩn BBox của finding này'}
              >
                {isHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </IconButton>
            </div>
          </div>

          {editing ? (
            <FindingEditor
              initialText={finding.findingText}
              originalText={finding.originalFindingText}
              initialTag={finding.abnormalityTag}
              onSave={(text, tag) => {
                onEditFindingText(text, tag);
                setEditing(false);
              }}
              onCancel={() => setEditing(false)}
            />
          ) : (
            <p className="text-[13px] leading-snug font-medium text-[var(--text-primary)]">
              {finding.findingText}
            </p>
          )}

          <FindingBoxPills
            finding={finding}
            color={color}
            selectedBox={selectedBox}
            onSelectFinding={onSelect}
            onSelectBox={onSelectBox}
            onStartDraw={onStartDraw}
            onDeleteBox={onDeleteBox}
            onResetOriginal={onResetOriginal}
          />

          <FindingReviewBar
            finding={finding}
            currentUser={currentUser}
            noteExpanded={noteExpanded}
            onReview={onReview}
            onAdoptReview={onAdoptReview}
            onToggleNote={onToggleNote}
            onUpdateNote={onUpdateNote}
          />
        </div>
      </div>
    </div>
  );
});
