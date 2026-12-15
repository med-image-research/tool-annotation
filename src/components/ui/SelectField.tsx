'use client';

import type { ComponentPropsWithRef } from 'react';

export function SelectField({
  className = '',
  ...props
}: ComponentPropsWithRef<'select'>) {
  return (
    <select
      {...props}
      className={`h-7 min-w-0 rounded-md border-0 bg-[var(--bg-control)] px-2 text-xs text-[var(--text-primary)] disabled:opacity-60 ${className}`}
    />
  );
}
