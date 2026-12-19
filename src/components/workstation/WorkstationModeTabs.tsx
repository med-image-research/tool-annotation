'use client';

import { Eye, ListChecks } from 'lucide-react';

export type WorkstationMode = 'view' | 'adjudicate';

const MODES = [
  { id: 'view', label: 'Xem dữ liệu', icon: Eye },
  { id: 'adjudicate', label: 'Duyệt đánh giá', icon: ListChecks },
] as const;

export function WorkstationModeTabs({
  mode,
  onChange,
}: {
  mode: WorkstationMode;
  onChange: (mode: WorkstationMode) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Không gian adjudicator"
      className="flex shrink-0 items-center rounded-lg border border-[var(--border-main)] bg-[var(--bg-control)] p-0.5"
    >
      {MODES.map(({ id, label, icon: Icon }, index) => (
        <button
          key={id}
          id={`tab-${id}`}
          type="button"
          role="tab"
          aria-selected={mode === id}
          aria-controls={`panel-${id}`}
          tabIndex={mode === id ? 0 : -1}
          onClick={() => onChange(id)}
          onKeyDown={(event) => {
            if (event.altKey || event.ctrlKey || event.metaKey) return;
            const next =
              event.key === 'Home'
                ? 0
                : event.key === 'End'
                  ? MODES.length - 1
                  : event.key === 'ArrowRight'
                    ? (index + 1) % MODES.length
                    : event.key === 'ArrowLeft'
                      ? (index - 1 + MODES.length) % MODES.length
                      : -1;
            if (next < 0) return;
            event.preventDefault();
            // Manual activation: arrows focus; Enter/Space opens the queue.
            document.getElementById(`tab-${MODES[next].id}`)?.focus();
          }}
          className="flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md border border-transparent px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] aria-selected:border-[var(--border-main)] aria-selected:bg-[var(--bg-panel)] aria-selected:text-[var(--accent-text)] aria-selected:shadow-xs"
        >
          <Icon
            aria-hidden="true"
            className="hidden size-3.5 min-[1440px]:block"
          />
          {label}
        </button>
      ))}
    </div>
  );
}
