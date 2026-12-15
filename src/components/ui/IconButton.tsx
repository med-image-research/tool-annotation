'use client';

import type { ComponentPropsWithRef, ReactNode } from 'react';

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

const GHOST_TONE_CLASSES: Record<IconButtonTone, string> = {
  default:
    'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)]',
  accent: 'text-[var(--accent-text)] hover:bg-[var(--accent-bg)]',
  warning: 'text-amber-600 dark:text-amber-300 hover:bg-amber-500/15',
  danger:
    'text-[var(--text-secondary)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10',
};

const SIZE_CLASSES = {
  sm: 'min-h-6 min-w-6 p-1',
  md: 'min-h-8 min-w-8 p-1.5',
  lg: 'min-h-9 min-w-9 p-2',
};

interface IconButtonProps extends ComponentPropsWithRef<'button'> {
  tone?: IconButtonTone;
  variant?: 'outlined' | 'ghost';
  size?: keyof typeof SIZE_CLASSES;
  children: ReactNode;
}

export function IconButton({
  tone = 'default',
  variant = 'outlined',
  size = 'md',
  className = '',
  children,
  type = 'button',
  title,
  'aria-label': label,
  ...props
}: IconButtonProps) {
  return (
    <button
      {...props}
      type={type}
      title={title}
      aria-label={label ?? title}
      className={`shrink-0 inline-flex items-center justify-center rounded-md transition-colors disabled:opacity-35 disabled:pointer-events-none ${SIZE_CLASSES[size]} ${variant === 'ghost' ? GHOST_TONE_CLASSES[tone] : `border ${TONE_CLASSES[tone]}`} ${className}`}
    >
      <span aria-hidden="true" className="contents">
        {children}
      </span>
    </button>
  );
}
