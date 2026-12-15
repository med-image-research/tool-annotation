'use client';

import { useCallback } from 'react';
import type { CanvasTool, SelectedBoxRef } from '@/lib/canvas/types';
import type { BoundingBox } from '@/lib/types/geometry';
import type { FindingPatchInput } from '@/lib/types/findings';
import type { XrayCase } from '@/lib/types/cases';
import { useBoxHistory } from '@/hooks/canvas/useBoxHistory';

interface UseWorkstationBoxActionsOptions {
  currentCase: XrayCase | null;
  mutateFinding: (args: {
    imageId: string;
    findingId: string;
    patch: FindingPatchInput;
  }) => void;
  setSelectedBox: (ref: SelectedBoxRef | null) => void;
  setTool: (tool: CanvasTool) => void;
}

export function useWorkstationBoxActions({
  currentCase,
  mutateFinding,
  setSelectedBox,
  setTool,
}: UseWorkstationBoxActionsOptions) {
  const { canUndo, canRedo, pushHistory, consumeStep } = useBoxHistory();

  const applyBoxEdit = useCallback(
    (
      findingId: string,
      nextBoxes: BoundingBox[],
      nextScores?: (number | null)[]
    ) => {
      const target = currentCase?.findings.find((f) => f.id === findingId);
      if (!currentCase || !target) return;
      const resolvedScores =
        nextScores ?? nextBoxes.map((_, i) => target.boxScores?.[i] ?? null);

      pushHistory(currentCase.imageId, findingId, target, {
        boxes: nextBoxes,
        boxScores: resolvedScores,
      });
      mutateFinding({
        imageId: currentCase.imageId,
        findingId,
        patch: { boxes: nextBoxes, boxScores: resolvedScores },
      });
    },
    [currentCase, mutateFinding, pushHistory]
  );

  const handleUpdateBox = useCallback(
    (findingId: string, boxIndex: number, nextBox: BoundingBox) => {
      const target = currentCase?.findings.find(
        (finding) => finding.id === findingId
      );
      if (!target) return;
      applyBoxEdit(
        findingId,
        target.boxes.map((box, index) => (index === boxIndex ? nextBox : box)),
        target.boxScores
      );
    },
    [applyBoxEdit, currentCase]
  );

  const handleAddBox = useCallback(
    (findingId: string, newBox: BoundingBox, score: number | null = null) => {
      const target = currentCase?.findings.find((f) => f.id === findingId);
      if (!target) return;
      const nextBoxes = [
        ...target.boxes.map((b) => [...b] as BoundingBox),
        newBox,
      ];
      const nextScores = [...(target.boxScores ?? []), score];
      applyBoxEdit(findingId, nextBoxes, nextScores);
      setSelectedBox({ findingId, boxIndex: nextBoxes.length - 1 });
      setTool('select');
    },
    [applyBoxEdit, currentCase, setSelectedBox, setTool]
  );

  const handleDeleteBox = useCallback(
    (findingId: string, boxIndex: number) => {
      const target = currentCase?.findings.find((f) => f.id === findingId);
      if (!target) return;
      applyBoxEdit(
        findingId,
        target.boxes.filter((_, i) => i !== boxIndex),
        (target.boxScores ?? []).filter((_, i) => i !== boxIndex)
      );
      setSelectedBox(null);
    },
    [applyBoxEdit, currentCase, setSelectedBox]
  );

  const stepHistory = useCallback(
    (direction: 'undo' | 'redo') => {
      const step = consumeStep(direction);
      if (!step) return;
      setSelectedBox(null);
      mutateFinding({
        imageId: step.entry.imageId,
        findingId: step.entry.findingId,
        patch: step.snapshot,
      });
    },
    [consumeStep, mutateFinding, setSelectedBox]
  );

  return {
    canUndo,
    canRedo,
    handleApplyBoxes: applyBoxEdit,
    handleUpdateBox,
    handleAddBox,
    handleDeleteBox,
    stepHistory,
  };
}
