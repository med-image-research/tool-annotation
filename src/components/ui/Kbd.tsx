import type { ReactNode } from 'react';

interface KbdProps {
  children: ReactNode;
  size?: 'sm' | 'md';
  className?: string;
}

export function Kbd({ children, size = 'md', className = '' }: KbdProps) {
  const sizeClass =
    size === 'sm' ? 'px-1 py-0.5 text-[10px] leading-none' : 'px-1.5 py-0.5 text-[11px] leading-tight';

  return (
    <kbd
      className={`inline-flex items-center justify-center rounded border border-[var(--border-main)] bg-[var(--bg-control)] font-mono font-medium text-[var(--accent-text)] whitespace-nowrap ${sizeClass} ${className}`}
    >
      {children}
    </kbd>
  );
}

interface KeyComboProps {
  keys: string[];
  separator?: '+' | '/';
  size?: 'sm' | 'md';
}

export function KeyCombo({ keys, separator, size = 'md' }: KeyComboProps) {
  return (
    <span className="inline-flex items-center gap-0.5 shrink-0">
      {keys.map((key, index) => (
        <span key={`${key}-${index}`} className="inline-flex items-center gap-0.5">
          {index > 0 && separator && (
            <span className="text-[10px] text-[var(--text-muted)] px-0.5">
              {separator}
            </span>
          )}
          <Kbd size={size}>{key}</Kbd>
        </span>
      ))}
    </span>
  );
}
