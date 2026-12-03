'use client';

import { useMemo } from 'react';
import { Check } from 'lucide-react';
import { getInferenceModelTheme } from '@/lib/colors';
import { CanvasBoxLabel } from './CanvasBoxLabel';
import type { CanvasTool, SelectedAiBoxRef } from '@/lib/canvas-types';
import type { BoundingBox, ModelInference, ReferenceFinding } from '@/lib/types';

export interface CanvasInferenceBoxesProps {
  activeFinding: ReferenceFinding | null;
  selectedAiBox: SelectedAiBoxRef | null;
  canApplyAiBox: boolean;
  effectiveTool: CanvasTool;
  showLabels: boolean;
  visibleInferences?: ModelInference[];
  onSelectAiBox: (ref: SelectedAiBoxRef | null) => void;
  onApplyAiBox: (box: BoundingBox, score: number | null) => void;
}

export function CanvasInferenceBoxes({
  visibleInferences = [],
  selectedAiBox,
  canApplyAiBox,
  effectiveTool,
  showLabels,
  activeFinding,
  onSelectAiBox,
  onApplyAiBox,
}: CanvasInferenceBoxesProps) {
  const modelRanks = useMemo(() => {
    const ranks = new Map<string, number>();
    for (const inference of visibleInferences) {
      if (!ranks.has(inference.modelName)) ranks.set(inference.modelName, ranks.size);
    }
    return ranks;
  }, [visibleInferences]);
  const multiModel = modelRanks.size > 1;

  return (
    <>
      {visibleInferences.map((inf) => {
        const theme = getInferenceModelTheme(inf.modelName);
        const modelRank = modelRanks.get(inf.modelName) ?? 0;
        const placeBottom = multiModel && modelRank % 2 === 1;

        return inf.predictedBoxes.map((pb, bIdx) => {
          const [x1, y1, x2, y2] = pb.box;
          const isAiSelected =
            selectedAiBox?.inferenceId === inf.id &&
            selectedAiBox?.boxIndex === bIdx;
          const aiScore = pb.confidence ?? null;

          return (
            <div
              key={`inf-${inf.id}-${bIdx}`}
              onPointerDown={(e) => {
                if (effectiveTool !== 'select' || e.button !== 0) return;
                e.stopPropagation();
                onSelectAiBox({ inferenceId: inf.id, boxIndex: bIdx });
              }}
              style={{
                left: `${x1 * 100}%`,
                top: `${y1 * 100}%`,
                width: `${(x2 - x1) * 100}%`,
                height: `${(y2 - y1) * 100}%`,
                borderColor: theme.hex,
                backgroundColor: theme.fill,
                boxShadow: isAiSelected
                  ? '0 0 0 1px #ffffff, 0 0 16px rgba(0,0,0,0.65)'
                  : undefined,
              }}
              className={`absolute border-2 ${
                placeBottom ? 'border-dotted' : 'border-dashed'
              } ${
                effectiveTool === 'select'
                  ? 'pointer-events-auto cursor-pointer'
                  : 'pointer-events-none'
              } ${isAiSelected ? 'z-25' : 'z-[5]'} ${
                activeFinding && activeFinding.boxes.length > 0 && !isAiSelected
                  ? 'opacity-45'
                  : ''
              }`}
            >
              {(showLabels || isAiSelected) && (
                <CanvasBoxLabel
                  box={pb.box}
                  label={inf.modelName}
                  color={theme.hex}
                  confidence={pb.confidence}
                  placeBottom={placeBottom}
                >
                  {isAiSelected && canApplyAiBox && (
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onApplyAiBox(pb.box, aiScore);
                      }}
                      title="Chọn BBox này làm annotation để chỉnh sửa & lưu"
                      className="ml-0.5 px-1 py-0.5 rounded bg-black/25 hover:bg-black/40 text-white inline-flex items-center gap-0.5"
                    >
                      <Check className="w-2.5 h-2.5" />
                      <span>Dùng</span>
                    </button>
                  )}
                </CanvasBoxLabel>
              )}
            </div>
          );
        });
      })}
    </>
  );
}
