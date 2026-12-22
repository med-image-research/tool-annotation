'use client';

import { Keyboard } from 'lucide-react';
import { Kbd, KeyCombo } from '@/components/ui/Kbd';
import { getCoreHintShortcuts } from '@/lib/canvas/shortcuts';

interface ShortcutHintBarProps {
  statusText: string;
  readOnly: boolean;
  onOpenShortcuts?: () => void;
}

export function ShortcutHintBar({
  statusText,
  readOnly,
  onOpenShortcuts,
}: ShortcutHintBarProps) {
  const coreShortcuts = getCoreHintShortcuts(readOnly);

  return (
    <div className="min-h-8 px-3 py-1 border-t border-[var(--border-main)] bg-[var(--bg-subpanel)] flex items-center justify-between gap-3 text-[11px] text-[var(--text-secondary)] shrink-0">
      <span className="truncate min-w-0" aria-live="polite">
        {statusText}
      </span>

      <div className="hidden lg:flex items-center gap-2.5 shrink-0">
        {coreShortcuts.map((shortcut) => (
          <span
            key={shortcut.id}
            title={shortcut.desc}
            className="inline-flex items-center gap-1 whitespace-nowrap"
          >
            <KeyCombo
              keys={shortcut.keys}
              separator={shortcut.separator}
              size="sm"
            />
            <span>{shortcut.hintLabel}</span>
          </span>
        ))}
        {onOpenShortcuts && (
          <button
            type="button"
            onClick={onOpenShortcuts}
            title="Xem tất cả phím tắt (?)"
            className="cursor-pointer inline-flex items-center gap-1 pl-2 ml-0.5 border-l border-[var(--border-main)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap"
          >
            <Keyboard className="w-3 h-3 text-sky-500" aria-hidden="true" />
            <Kbd size="sm">?</Kbd>
          </button>
        )}
      </div>
    </div>
  );
}
