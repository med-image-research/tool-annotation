'use client';

import type { ComponentPropsWithRef } from 'react';

type TextFieldProps =
  | (ComponentPropsWithRef<'input'> & { as?: 'input' })
  | (ComponentPropsWithRef<'textarea'> & { as: 'textarea' });

export function TextField({ className = '', ...props }: TextFieldProps) {
  const shared =
    'text-field w-full rounded-lg border-[var(--border-strong)] bg-[var(--bg-panel)] px-3 text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-text)] disabled:opacity-60';

  if (props.as === 'textarea') {
    const { as: Field, ...attributes } = props;
    return (
      <Field
        {...attributes}
        className={`${shared} min-h-28 resize-y overflow-y-auto border py-2 text-base leading-6 sm:text-sm sm:leading-5 ${className}`}
      />
    );
  }
  const { as: Field = 'input', ...attributes } = props;
  return (
    <Field
      {...attributes}
      className={`${shared} h-12 border-2 text-base leading-6 ${className}`}
    />
  );
}
