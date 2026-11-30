'use client';

import { useCallback, useRef } from 'react';
import type { CanvasTool, SelectedBoxRef } from '@/components/XrayCanvas';
import type { BoundingBox, FindingPatchInput, ReferenceFinding, XrayCase } from '@/lib/types';
import { useBoxHistory } from './useBoxHistory';

interface UseWorkstationBoxActionsOptions {
  currentCase: XrayCase | null;
  patchFindingInCache: (
    findingId: string,
    updater: (f: ReferenceFinding) => ReferenceFinding
  ) => void;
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
  patchFindingInCache,
  mutateFinding,
  setSelectedBox,
  setTool,
}: UseWorkstationBoxActionsOptions) {
  const { canUndo, canRedo, pushHistory, consumeStep } = useBoxHistory();
  const dragStartBoxesRef = useRef<Map<string, BoundingBox[]>>(new Map());

  const applyBoxEdit = useCallback(
    (findingId: string, nextBoxes: BoundingBox[], nextScores?: (number | null)[]) => {
      const target = currentCase?.findings.find((f) => f.id === findingId);
      if (!currentCase || !target) return;
      const prevBoxes = target.boxes.map((b) => [...b] as BoundingBox);
      const resolvedScores =
        nextScores ?? nextBoxes.map((_, i) => target.boxScores?.[i] ?? null);

      pushHistory(currentCase.imageId, findingId, prevBoxes, nextBoxes);
      mutateFinding({
        imageId: currentCase.imageId,
        findingId,
        patch: { boxes: nextBoxes, boxScores: resolvedScores },
      });
    },
    [currentCase, mutateFinding, pushHistory]
  );

  const handleUpdateBox = useCallback(
    (findingId: string, boxIndex: number, nextBox: BoundingBox, commit: boolean) => {
      const currentFinding = currentCase?.findings.find((f) => f.id === findingId);
      if (!currentCase || !currentFinding) return;

      if (!dragStartBoxesRef.current.has(findingId)) {
        dragStartBoxesRef.current.set(
          findingId,
          currentFinding.boxes.map((b) => [...b] as BoundingBox)
        );
      }

      const latestBoxes = currentFinding.boxes.map((b, i) =>
        i === boxIndex ? nextBox : b
      );

      if (!commit) {
        patchFindingInCache(findingId, (f) => ({
          ...f,
          boxes: f.boxes.map((b, i) => (i === boxIndex ? nextBox : b)),
          updatedAt: new Date().toISOString(),
        }));
        return;
      }

      const prevBoxes = dragStartBoxesRef.current.get(findingId);
      dragStartBoxesRef.current.delete(findingId);
      if (prevBoxes) pushHistory(currentCase.imageId, findingId, prevBoxes, latestBoxes);

      mutateFinding({
        imageId: currentCase.imageId,
        findingId,
        patch: { boxes: latestBoxes },
      });
    },
    [currentCase, mutateFinding, patchFindingInCache, pushHistory]
  );

  const handleAddBox = useCallback(
    (findingId: string, newBox: BoundingBox) => {
      const target = currentCase?.findings.find((f) => f.id === findingId);
      if (!target) return;
      const nextBoxes = [...target.boxes.map((b) => [...b] as BoundingBox), newBox];
      const nextScores = [...(target.boxScores ?? []), null];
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

  const handleResetBoxesToOriginal = useCallback(
    (findingId: string) => {
      const target = currentCase?.findings.find((f) => f.id === findingId);
      if (!target) return;
      applyBoxEdit(
        findingId,
        target.originalBoxes.map((b) => [...b] as BoundingBox)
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
        patch: { boxes: step.boxes },
      });
    },
    [consumeStep, mutateFinding, setSelectedBox]
  );

  return {
    canUndo,
    canRedo,
    handleUpdateBox,
    handleAddBox,
    handleDeleteBox,
    handleResetBoxesToOriginal,
    stepHistory,
  };
}
