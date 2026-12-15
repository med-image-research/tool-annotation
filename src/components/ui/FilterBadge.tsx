'use client';

import type { ComponentPropsWithRef } from 'react';

interface FilterBadgeProps extends ComponentPropsWithRef<'button'> {
  active: boolean;
  tone?: 'default' | 'warning';
  compact?: boolean;
}

export function FilterBadge({
  active,
  tone = 'default',
  compact = false,
  className = '',
  ...props
}: FilterBadgeProps) {
  return (
    <button
      {...props}
      type="button"
      aria-pressed={active}
      className={`whitespace-nowrap rounded-md text-[11px] font-medium leading-4 transition-colors ${compact ? 'min-h-6 px-2 py-0.5' : 'min-h-7 px-1 py-1'} ${
        active
          ? tone === 'warning'
            ? 'bg-amber-500/18 text-amber-700 dark:text-amber-300'
            : 'bg-[var(--accent-bg)] text-[var(--accent-text)]'
          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-control)] hover:text-[var(--text-primary)]'
      } ${className}`}
    />
  );
}
