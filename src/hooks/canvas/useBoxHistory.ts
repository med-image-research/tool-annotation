'use client';

import { useCallback, useState } from 'react';
import {
  createBoxHistoryEntry,
  type BoxHistoryEntry,
  type BoxSnapshot,
} from '@/domain/annotations/box-history';

export function useBoxHistory() {
  const [undoStack, setUndoStack] = useState<BoxHistoryEntry[]>([]);
  const [redoStack, setRedoStack] = useState<BoxHistoryEntry[]>([]);

  const pushHistory = useCallback(
    (
      imageId: string,
      findingId: string,
      previous: BoxSnapshot,
      next: BoxSnapshot
    ) => {
      setUndoStack((prev) => [
        ...prev.slice(-39),
        createBoxHistoryEntry(imageId, findingId, previous, next),
      ]);
      setRedoStack([]);
    },
    []
  );

  const consumeStep = useCallback(
    (
      direction: 'undo' | 'redo'
    ): { entry: BoxHistoryEntry; snapshot: BoxSnapshot } | null => {
      const source = direction === 'undo' ? undoStack : redoStack;
      if (source.length === 0) return null;

      const entry = source[source.length - 1];
      const snapshot = direction === 'undo' ? entry.previous : entry.next;

      if (direction === 'undo') {
        setUndoStack((s) => s.slice(0, -1));
        setRedoStack((s) => [...s, entry]);
      } else {
        setRedoStack((s) => s.slice(0, -1));
        setUndoStack((s) => [...s, entry]);
      }

      return { entry, snapshot };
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
