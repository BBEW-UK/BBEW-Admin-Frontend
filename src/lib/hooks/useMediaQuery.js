'use client';

import { useSyncExternalStore } from 'react';

/**
 * Subscribes to a media query. Returns `serverValue` during SSR/prerender and the first
 * hydration pass, so markup stays deterministic.
 */
export function useMediaQuery(query, serverValue = false) {
  return useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia(query);
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
    () => serverValue,
  );
}

/** True on devices with a mouse/trackpad (magnetic and hover effects only apply there). */
export function useFinePointer() {
  return useMediaQuery('(hover: hover) and (pointer: fine)');
}

/** Tailwind `lg` breakpoint (64rem). */
export function useIsDesktop() {
  return useMediaQuery('(min-width: 64rem)');
}
