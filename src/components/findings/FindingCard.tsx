'use client';

import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Pencil,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import { isAbnormalFocus } from '@/domain/findings/abnormality';
import {
  isAdjudicatorUser,
  isFindingRejectedByViewer,
} from '@/domain/findings/consensus';
import { filterInferencesByModel } from '@/domain/inferences/inferences';
import type { AuthUser } from '@/lib/types/auth';
import type { ReferenceFinding } from '@/lib/types/findings';
import type { ModelInference } from '@/lib/types/inferences';
import type { SelectedBoxRef } from '@/lib/canvas/types';
import { AbnormalityBadge } from '../ui/AbnormalityBadge';
import { IconButton } from '../ui/IconButton';
import { FindingBoxPills } from './FindingBoxPills';
import { FindingEditor } from './FindingEditor';
import { FindingInferencesBar } from './FindingInferencesBar';
import { FindingReviewBar } from './FindingReviewBar';

interface FindingCardProps {
  readOnly?: boolean;
  finding: ReferenceFinding;
  currentUser: AuthUser | null;
  isActive: boolean;
  noteExpanded: boolean;
  selectedBox: SelectedBoxRef | null;
  inferences?: ModelInference[];
  modelFilter?: string;
  isDeleting?: boolean;
  onSelect: () => void;
  onSelectBox: (ref: SelectedBoxRef) => void;
  onStartDraw: () => void;
  onDeleteBox: (boxIndex: number) => void;
  onEditFindingText: (findingText: string, abnormalityTag: string) => void;
  onDeleteFinding: () => void;
  onReview: (
    decision: 'approved' | 'rejected' | 'draft',
    isFinalResolution?: boolean
  ) => void;
  onToggleNote: () => void;
  onUpdateNote: (note: string) => void;
  onApplyInference?: (inference: ModelInference) => void;
}

export const FindingCard = memo(function FindingCard({
  readOnly = false,
  finding,
  currentUser,
  isActive,
  noteExpanded,
  selectedBox,
  inferences = [],
  modelFilter = 'both',
  isDeleting = false,
  onSelect,
  onSelectBox,
  onStartDraw,
  onDeleteBox,
  onEditFindingText,
  onDeleteFinding,
  onReview,
  onToggleNote,
  onUpdateNote,
  onApplyInference,
}: FindingCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isActive) return;
    const frame = window.requestAnimationFrame(() =>
      cardRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    );
    return () => window.cancelAnimationFrame(frame);
  }, [isActive]);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const abnormal = isAbnormalFocus(finding.abnormalityStatus);
  const isVerified = finding.verificationStatus === 'verified';
  const isConflict = finding.consensusStatus === 'conflict';
  const isResolved = finding.consensusStatus === 'resolved';
  const isModifiedText = Boolean(
    finding.originalFindingText &&
    finding.findingText.trim() !== finding.originalFindingText.trim()
  );
  const rejectedByViewer = isFindingRejectedByViewer(finding, currentUser);
  const isDraft = finding.reviews?.some(
    (review) => review.userId === currentUser?.id && review.decision === 'draft'
  );
  const displayedInferences = useMemo(
    () => filterInferencesByModel(inferences, modelFilter),
    [inferences, modelFilter]
  );
  const hasInferenceControls = Boolean(
    onApplyInference && displayedInferences.length > 0
  );

  return (
    <div
      ref={cardRef}
      data-finding-card={finding.id}
      data-active={isActive}
      onClick={onSelect}
      className={`rounded-xl border transition-all cursor-pointer overflow-hidden ${
        isConflict
          ? 'bg-amber-500/5 border-amber-500/55 shadow-sm'
          : isActive
            ? 'bg-[var(--bg-card-active)] border-[var(--accent-border)] shadow-sm'
            : abnormal
              ? 'bg-[var(--bg-card)] border-[var(--border-main)] hover:border-[var(--border-strong)]'
              : 'bg-[var(--bg-card)] border-[var(--border-main)] hover:border-[var(--border-strong)]'
      }`}
    >
      <div className="flex">
        <div
          className="w-1.5 shrink-0"
          style={{
            backgroundColor: isActive ? 'var(--accent-text)' : 'transparent',
          }}
        />

        <div className="flex-1 p-3 min-w-0 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center flex-wrap gap-1.5 min-w-0">
              <span
                className="px-1.5 py-0.5 rounded font-mono text-[11px] font-bold shrink-0 text-[var(--bg-panel)]"
                style={{ backgroundColor: 'var(--accent-text)' }}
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
                  Đã duyệt
                </span>
              )}

              {isVerified && !isResolved && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35 shrink-0">
                  <Check className="w-2.5 h-2.5" />
                  Xác nhận
                </span>
              )}

              {rejectedByViewer && (
                <span className="inline-flex items-center gap-1 text-[10px] text-[var(--text-secondary)]">
                  <XCircle aria-hidden="true" className="size-3" /> Không đồng ý
                </span>
              )}
              {isDraft && !isVerified && (
                <span className="text-[10px] text-[var(--text-muted)]">
                  Đang làm
                </span>
              )}

              {isModifiedText && (
                <span className="px-1.5 py-0.5 rounded text-[10px] bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30 shrink-0">
                  Đã sửa text
                </span>
              )}
            </div>

            {isActive && !readOnly && (
              <div
                className="flex items-center gap-1 shrink-0"
                onClick={(e) => e.stopPropagation()}
              >
                <IconButton
                  onClick={() => {
                    setConfirmDelete(false);
                    setEditing(true);
                  }}
                  title="Chỉnh sửa nội dung Finding & nhãn"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </IconButton>

                {confirmDelete ? (
                  <div className="inline-flex items-center gap-1 pl-1.5 pr-1 py-0.5 rounded-md bg-rose-500/12 border border-rose-500/35 text-[10.5px]">
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={() => {
                        onDeleteFinding();
                        setConfirmDelete(false);
                      }}
                      className="px-1.5 py-0.5 rounded bg-rose-600 text-white font-semibold hover:bg-rose-500 disabled:opacity-50"
                    >
                      {isDeleting ? 'Đang xóa...' : 'Xóa'}
                    </button>
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={() => setConfirmDelete(false)}
                      className="px-1 py-0.5 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      Hủy
                    </button>
                  </div>
                ) : (
                  <IconButton
                    tone="danger"
                    onClick={() => setConfirmDelete(true)}
                    title="Xóa Finding này"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </IconButton>
                )}
              </div>
            )}
          </div>

          {editing && !readOnly ? (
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

          {isActive && (
            <>
              <FindingBoxPills
                readOnly={readOnly}
                finding={finding}
                selectedBox={selectedBox}
                hasInferences={hasInferenceControls}
                onSelectFinding={onSelect}
                onSelectBox={onSelectBox}
                onStartDraw={onStartDraw}
                onDeleteBox={onDeleteBox}
              />

              {onApplyInference && (
                <FindingInferencesBar
                  readOnly={readOnly}
                  inferences={displayedInferences}
                  allowApply={finding.abnormalityStatus !== 'normal'}
                  appliedBoxes={finding.boxes}
                  rejectedByViewer={rejectedByViewer}
                  onSelectFinding={onSelect}
                  onApplyInference={onApplyInference}
                  onReopenFromReject={() =>
                    onReview('draft', isAdjudicatorUser(currentUser))
                  }
                />
              )}

              {!readOnly && (
                <FindingReviewBar
                  finding={finding}
                  currentUser={currentUser}
                  noteExpanded={noteExpanded}
                  showReopenAction={!hasInferenceControls}
                  onReview={onReview}
                  onToggleNote={onToggleNote}
                  onUpdateNote={onUpdateNote}
                />
              )}
              {readOnly && finding.doctorNote && (
                <p className="border-t border-[var(--border-main)] pt-2 text-xs text-[var(--text-secondary)] whitespace-pre-wrap">
                  {finding.doctorNote}
                </p>
              )}
            </>
          )}
          {!isActive && (
            <button
              type="button"
              onClick={onSelect}
              className="min-h-8 text-xs text-[var(--accent-text)]"
            >
              {readOnly ? 'Xem finding →' : 'Chọn để đánh giá →'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
});
