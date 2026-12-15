'use client';

import { useEffect, useRef } from 'react';

export function useToolbarNavigation() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const toolbar = ref.current;
    if (!toolbar || 'focusGroup' in HTMLElement.prototype) return;
    const controls = Array.from(
      toolbar.querySelectorAll<HTMLButtonElement>(
        'button:not([popover] button)'
      )
    );
    const activate = (control: HTMLButtonElement) => {
      for (const item of controls) item.tabIndex = item === control ? 0 : -1;
    };
    const first = controls.find((control) => !control.disabled);
    if (first) activate(first);
    const onFocus = (event: FocusEvent) => {
      if (
        event.target instanceof HTMLButtonElement &&
        controls.includes(event.target)
      )
        activate(event.target);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.isComposing
      )
        return;
      const available = controls.filter((control) => !control.disabled);
      const index = available.indexOf(
        document.activeElement as HTMLButtonElement
      );
      if (index < 0) return;
      const direction = getComputedStyle(toolbar).direction === 'rtl' ? -1 : 1;
      const step =
        event.key === 'ArrowRight'
          ? direction
          : event.key === 'ArrowLeft'
            ? -direction
            : 0;
      const next =
        event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? available.length - 1
            : step
              ? (index + step + available.length) % available.length
              : -1;
      if (next < 0) return;
      event.preventDefault();
      activate(available[next]);
      available[next].focus();
    };
    toolbar.addEventListener('focusin', onFocus);
    toolbar.addEventListener('keydown', onKeyDown);
    return () => {
      toolbar.removeEventListener('focusin', onFocus);
      toolbar.removeEventListener('keydown', onKeyDown);
      for (const control of controls) control.removeAttribute('tabindex');
    };
  }, []);

  return ref;
}
