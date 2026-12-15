'use client';

import type { ButtonHTMLAttributes, ReactNode } from 'react';

type IconButtonTone = 'default' | 'accent' | 'warning' | 'danger';

const TONE_CLASSES: Record<IconButtonTone, string> = {
  default:
    'bg-[var(--bg-control)] border-[var(--border-main)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
  accent:
    'bg-[var(--accent-bg)] border-[var(--accent-border)] text-[var(--accent-text)]',
  warning:
    'bg-amber-500/15 border-amber-500/40 text-amber-600 dark:text-amber-300',
  danger:
    'bg-[var(--bg-control)] border-[var(--border-main)] text-[var(--text-secondary)] hover:text-rose-600 hover:border-rose-500/40 dark:hover:text-rose-400',
};

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: IconButtonTone;
  children: ReactNode;
}

export function IconButton({
  tone = 'default',
  className = '',
  children,
  ...props
}: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={props['aria-label'] ?? props.title}
      className={`min-h-8 min-w-8 inline-flex items-center justify-center p-1.5 rounded-md border transition-colors ${TONE_CLASSES[tone]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
