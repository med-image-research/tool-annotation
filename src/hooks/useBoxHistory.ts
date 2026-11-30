'use client';

import { useCallback, useState } from 'react';
import type { BoundingBox } from '@/lib/types';

export interface BoxHistoryEntry {
  imageId: string;
  findingId: string;
  prevBoxes: BoundingBox[];
  nextBoxes: BoundingBox[];
}

export function useBoxHistory() {
  const [undoStack, setUndoStack] = useState<BoxHistoryEntry[]>([]);
  const [redoStack, setRedoStack] = useState<BoxHistoryEntry[]>([]);

  const pushHistory = useCallback(
    (
      imageId: string,
      findingId: string,
      prevBoxes: BoundingBox[],
      nextBoxes: BoundingBox[]
    ) => {
      setUndoStack((prev) => [
        ...prev.slice(-39),
        {
          imageId,
          findingId,
          prevBoxes: prevBoxes.map((b) => [...b] as BoundingBox),
          nextBoxes: nextBoxes.map((b) => [...b] as BoundingBox),
        },
      ]);
      setRedoStack([]);
    },
    []
  );

  const consumeStep = useCallback(
    (direction: 'undo' | 'redo'): { entry: BoxHistoryEntry; boxes: BoundingBox[] } | null => {
      const source = direction === 'undo' ? undoStack : redoStack;
      if (source.length === 0) return null;

      const entry = source[source.length - 1];
      const boxes = direction === 'undo' ? entry.prevBoxes : entry.nextBoxes;

      if (direction === 'undo') {
        setUndoStack((s) => s.slice(0, -1));
        setRedoStack((s) => [...s, entry]);
      } else {
        setRedoStack((s) => s.slice(0, -1));
        setUndoStack((s) => [...s, entry]);
      }

      return { entry, boxes };
    },
    [redoStack, undoStack]
  );

  return {
    canUndo: undoStack.length > 0,
    canRedo: redoStack.length > 0,
    pushHistory,
    consumeStep,
  };
}
