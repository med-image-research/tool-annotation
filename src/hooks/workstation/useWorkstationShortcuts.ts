'use client';

import { useEffect } from 'react';
import { blocksWorkstationShortcut } from '@/lib/browser/keyboard';
import { isAdjudicatorUser } from '@/domain/findings/consensus';
import type { AuthUser } from '@/lib/types/auth';
import type { XrayCase } from '@/lib/types/cases';
import type { CanvasTool, SelectedBoxRef } from '@/lib/canvas/types';

interface WorkstationShortcutsOptions {
  currentCase: XrayCase | null;
  currentUser: AuthUser;
  activeFindingId: string | null;
  selectedBox: SelectedBoxRef | null;
  tool: CanvasTool;
  shortcutsOpen: boolean;
  onSetTool: (tool: CanvasTool) => void;
  onSelectBox: (ref: SelectedBoxRef | null) => void;
  onSelectFinding: (id: string) => void;
  onToggleLabels: () => void;
  onToggleInvert: () => void;
  onToggleShortcuts: (open?: boolean) => void;
  onPrevCase: () => void;
  onNextCase: () => void;
  onVerifyAllAndNext: () => void;
  onStepHistory: (dir: 'undo' | 'redo') => void;
  onApproveFinding: (findingId: string, isFinal: boolean) => void;
  onDeleteBox: (findingId: string, boxIndex: number) => void;
}

export function useWorkstationShortcuts({
  currentCase,
  currentUser,
  activeFindingId,
  selectedBox,
  tool,
  shortcutsOpen,
  onSetTool,
  onSelectBox,
  onSelectFinding,
  onToggleLabels,
  onToggleInvert,
  onToggleShortcuts,
  onPrevCase,
  onNextCase,
  onVerifyAllAndNext,
  onStepHistory,
  onApproveFinding,
  onDeleteBox,
}: WorkstationShortcutsOptions) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (shortcutsOpen || blocksWorkstationShortcut(e)) return;

      const lower = e.key.toLowerCase();
      if (
        isAdjudicatorUser(currentUser) &&
        (lower === 'b' ||
          lower === '1' ||
          lower === 'delete' ||
          lower === 'backspace' ||
          ((e.ctrlKey || e.metaKey) && ['z', 'y', 'enter'].includes(lower)))
      )
        return;
      if ((e.ctrlKey || e.metaKey) && (lower === 'z' || lower === 'y')) {
        e.preventDefault();
        onStepHistory(lower === 'y' || e.shiftKey ? 'redo' : 'undo');
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        onVerifyAllAndNext();
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === '?' || (e.key === '/' && e.shiftKey)) {
        e.preventDefault();
        onToggleShortcuts();
        return;
      }

      if (e.key === 'Escape') {
        if (shortcutsOpen) onToggleShortcuts(false);
        else if (tool === 'draw') onSetTool('select');
        else onSelectBox(null);
        return;
      }

      if (lower === 'v') onSetTool('select');
      else if (lower === 'b') onSetTool('draw');
      else if (lower === 'h') onSetTool('pan');
      else if (lower === 'l') onToggleLabels();
      else if (lower === 'i') onToggleInvert();
      else if (e.key === '[') onPrevCase();
      else if (e.key === ']') onNextCase();
      else if (e.key === 'ArrowUp' && currentCase) {
        e.preventDefault();
        const idx = currentCase.findings.findIndex(
          (f) => f.id === activeFindingId
        );
        const prevIdx = idx > 0 ? idx - 1 : currentCase.findings.length - 1;
        if (currentCase.findings[prevIdx]) {
          onSelectFinding(currentCase.findings[prevIdx].id);
        }
      } else if (e.key === 'ArrowDown' && currentCase) {
        e.preventDefault();
        const idx = currentCase.findings.findIndex(
          (f) => f.id === activeFindingId
        );
        const nextIdx = idx < currentCase.findings.length - 1 ? idx + 1 : 0;
        if (currentCase.findings[nextIdx]) {
          onSelectFinding(currentCase.findings[nextIdx].id);
        }
      } else if (e.key === '1' && activeFindingId) {
        onApproveFinding(activeFindingId, isAdjudicatorUser(currentUser));
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedBox) {
        e.preventDefault();
        onDeleteBox(selectedBox.findingId, selectedBox.boxIndex);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeFindingId,
    currentCase,
    currentUser,
    onApproveFinding,
    onDeleteBox,
    onNextCase,
    onPrevCase,
    onSelectBox,
    onSelectFinding,
    onSetTool,
    onStepHistory,
    onToggleInvert,
    onToggleLabels,
    onToggleShortcuts,
    onVerifyAllAndNext,
    selectedBox,
    shortcutsOpen,
    tool,
  ]);
}
