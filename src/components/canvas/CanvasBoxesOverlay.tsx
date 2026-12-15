'use client';

import type { PointerEvent as ReactPointerEvent } from 'react';
import { Trash2 } from 'lucide-react';
import type { ResizeHandle } from '@/domain/annotations/bbox';
import { DOCTOR_BOX_THEME, type DoctorBoxTheme } from '@/lib/canvas/themes';
import { BoxResizeHandles } from './BoxResizeHandles';
import {
  CanvasInferenceBoxes,
  type CanvasInferenceBoxesProps,
} from './CanvasInferenceBoxes';
import { CanvasBoxLabel } from './CanvasBoxLabel';
import type { BoundingBox } from '@/lib/types/geometry';
import type { ReferenceFinding } from '@/lib/types/findings';
import type { SelectedBoxRef } from '@/lib/canvas/types';

interface CanvasBoxesOverlayProps extends CanvasInferenceBoxesProps {
  readOnly?: boolean;
  annotationLabel?: string;
  onSelectBox?: (ref: SelectedBoxRef) => void;
  visibleFindings: ReferenceFinding[];
  activeColor: DoctorBoxTheme;
  selectedBox: SelectedBoxRef | null;
  drawPreviewBox: BoundingBox | null;
  onStartMoveBox: (
    e: ReactPointerEvent<HTMLDivElement>,
    findingId: string,
    boxIndex: number,
    box: BoundingBox
  ) => void;
  onStartResizeBox: (
    e: ReactPointerEvent<HTMLDivElement>,
    findingId: string,
    boxIndex: number,
    handle: ResizeHandle,
    box: BoundingBox
  ) => void;
  onDeleteBox: (findingId: string, boxIndex: number) => void;
}

export function CanvasBoxesOverlay({
  readOnly = false,
  annotationLabel = 'Bác sĩ',
  onSelectBox,
  visibleFindings,
  activeFinding,
  activeColor,
  selectedBox,
  selectedAiBox,
  canApplyAiBox,
  effectiveTool,
  showLabels,
  drawPreviewBox,
  visibleInferences = [],
  onStartMoveBox,
  onStartResizeBox,
  onDeleteBox,
  onSelectAiBox,
  onApplyAiBox,
}: CanvasBoxesOverlayProps) {
  return (
    <>
      {visibleFindings.map((f) => {
        const color = DOCTOR_BOX_THEME;
        const isActiveFinding = f.id === activeFinding?.id;

        return f.boxes.map((b, bIdx) => {
          const isSelected =
            selectedBox?.findingId === f.id && selectedBox?.boxIndex === bIdx;

          return (
            <div
              key={`${f.id}-box-${bIdx}`}
              data-finding-id={f.id}
              data-box-source="doctor"
              data-selected={isSelected}
              onPointerDown={(e) => {
                if (readOnly) {
                  if (effectiveTool !== 'select' || e.button !== 0) return;
                  e.stopPropagation();
                  onSelectBox?.({ findingId: f.id, boxIndex: bIdx });
                } else onStartMoveBox(e, f.id, bIdx, b);
              }}
              style={{
                left: `${b[0] * 100}%`,
                top: `${b[1] * 100}%`,
                width: `${(b[2] - b[0]) * 100}%`,
                height: `${(b[3] - b[1]) * 100}%`,
                borderColor: color.hex,
                backgroundColor: isSelected
                  ? color.fillStrong
                  : isActiveFinding
                    ? color.fill
                    : 'transparent',
                boxShadow: isSelected
                  ? '0 0 0 2px #ffffff, 0 0 0 4px rgba(0,0,0,0.8)'
                  : undefined,
              }}
              className={`absolute border-solid ${isSelected ? 'border-[3px]' : 'border-2'} transition-colors ${
                effectiveTool === 'select'
                  ? readOnly
                    ? 'cursor-pointer pointer-events-auto'
                    : 'cursor-move pointer-events-auto'
                  : 'pointer-events-none'
              } ${isSelected ? 'z-20' : isActiveFinding ? 'z-10' : 'z-0'}`}
            >
              {(showLabels || isSelected) && (
                <CanvasBoxLabel
                  box={b}
                  label={annotationLabel}
                  detail={f.rfLabel}
                  color={color.hex}
                  confidence={f.boxScores?.[bIdx]}
                >
                  {f.verificationStatus === 'verified' && <span>✓</span>}
                  {isSelected && !readOnly && (
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteBox(f.id, bIdx);
                      }}
                      title="Xóa BBox này (Delete)"
                      className="ml-0.5 p-0.5 rounded hover:bg-black/20"
                    >
                      <Trash2 className="w-2.5 h-2.5" />
                    </button>
                  )}
                </CanvasBoxLabel>
              )}

              {isSelected && !readOnly && effectiveTool === 'select' && (
                <BoxResizeHandles
                  color={color.hex}
                  onResize={(event, handle) =>
                    onStartResizeBox(event, f.id, bIdx, handle, b)
                  }
                />
              )}
            </div>
          );
        });
      })}

      <CanvasInferenceBoxes
        visibleInferences={visibleInferences}
        selectedAiBox={selectedAiBox}
        canApplyAiBox={canApplyAiBox}
        effectiveTool={effectiveTool}
        showLabels={showLabels}
        activeFinding={activeFinding}
        onSelectAiBox={onSelectAiBox}
        onApplyAiBox={onApplyAiBox}
      />

      {drawPreviewBox && (
        <div
          style={{
            left: `${drawPreviewBox[0] * 100}%`,
            top: `${drawPreviewBox[1] * 100}%`,
            width: `${(drawPreviewBox[2] - drawPreviewBox[0]) * 100}%`,
            height: `${(drawPreviewBox[3] - drawPreviewBox[1]) * 100}%`,
            borderColor: activeColor.hex,
            backgroundColor: activeColor.fillStrong,
          }}
          className="absolute border-2 border-dashed pointer-events-none z-30"
        >
          <CanvasBoxLabel
            box={drawPreviewBox}
            label={activeFinding?.rfLabel ?? ''}
            color={activeColor.hex}
            detail={`${Math.round((drawPreviewBox[2] - drawPreviewBox[0]) * 100)}% × ${Math.round((drawPreviewBox[3] - drawPreviewBox[1]) * 100)}%`}
          />
        </div>
      )}
    </>
  );
}
