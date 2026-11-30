'use client';

import { useEffect } from 'react';
import type { AuthUser, XrayCase } from '@/lib/types';
import type { CanvasTool, SelectedBoxRef } from '@/components/XrayCanvas';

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
  onToggleGhostOriginal: () => void;
  onToggleLabels: () => void;
  onToggleInvert: () => void;
  onToggleShortcuts: (open?: boolean) => void;
  onPrevCase: () => void;
  onNextCase: () => void;
  onVerifyAllAndNext: () => void;
  onStepHistory: (dir: 'undo' | 'redo') => void;
  onApproveFinding: (findingId: string, isFinal: boolean) => void;
  onToggleVisibility: (findingId: string) => void;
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
  onToggleGhostOriginal,
  onToggleLabels,
  onToggleInvert,
  onToggleShortcuts,
  onPrevCase,
  onNextCase,
  onVerifyAllAndNext,
  onStepHistory,
  onApproveFinding,
  onToggleVisibility,
  onDeleteBox,
}: WorkstationShortcutsOptions) {
  useEffect(() => {
    const isTyping = (target: EventTarget | null) =>
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement;

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        onStepHistory(e.shiftKey ? 'redo' : 'undo');
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        onVerifyAllAndNext();
        return;
      }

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

      const lower = e.key.toLowerCase();
      if (lower === 'v') onSetTool('select');
      else if (lower === 'b') onSetTool('draw');
      else if (lower === 'h') onSetTool('pan');
      else if (lower === 'g') onToggleGhostOriginal();
      else if (lower === 'l') onToggleLabels();
      else if (lower === 'i') onToggleInvert();
      else if (e.key === '[') onPrevCase();
      else if (e.key === ']') onNextCase();
      else if (e.key === 'ArrowUp' && currentCase) {
        e.preventDefault();
        const idx = currentCase.findings.findIndex((f) => f.id === activeFindingId);
        const prevIdx = idx > 0 ? idx - 1 : currentCase.findings.length - 1;
        if (currentCase.findings[prevIdx]) {
          onSelectFinding(currentCase.findings[prevIdx].id);
        }
      } else if (e.key === 'ArrowDown' && currentCase) {
        e.preventDefault();
        const idx = currentCase.findings.findIndex((f) => f.id === activeFindingId);
        const nextIdx = idx < currentCase.findings.length - 1 ? idx + 1 : 0;
        if (currentCase.findings[nextIdx]) {
          onSelectFinding(currentCase.findings[nextIdx].id);
        }
      } else if (e.key === '1' && activeFindingId) {
        const isAdjudicator =
          currentUser.role === 'adjudicator' || currentUser.reviewerSlot === 3;
        onApproveFinding(activeFindingId, isAdjudicator);
      } else if (e.key === '3' && activeFindingId) {
        onToggleVisibility(activeFindingId);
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
    onToggleGhostOriginal,
    onToggleInvert,
    onToggleLabels,
    onToggleShortcuts,
    onToggleVisibility,
    onVerifyAllAndNext,
    selectedBox,
    shortcutsOpen,
    tool,
  ]);
}
