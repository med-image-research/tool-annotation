'use client';

import { useEffect } from 'react';

/** Load compatibility code only on browsers missing native overlay controls. */
export function useNativeOverlaySupport() {
  useEffect(() => {
    async function ensureSupport() {
      if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
        await import('@oddbird/popover-polyfill');
      }
      if (!('commandForElement' in HTMLButtonElement.prototype)) {
        await import('invokers-polyfill');
      }
    }
    void ensureSupport();
  }, []);
}
