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
    <div className="shrink-0 border-b border-[var(--border-main)] bg-[var(--bg-panel)] px-4">
      <div
        role="tablist"
        aria-label="Không gian adjudicator"
        className="flex items-center gap-5 overflow-x-auto"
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
            className="relative flex min-h-11 shrink-0 items-center gap-2 text-sm font-medium text-[var(--text-secondary)] aria-selected:text-[var(--accent-text)] aria-selected:after:absolute aria-selected:after:inset-x-0 aria-selected:after:bottom-0 aria-selected:after:border-b-2 aria-selected:after:border-current"
          >
            <Icon aria-hidden="true" className="size-4" />
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
