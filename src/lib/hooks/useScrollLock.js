'use client';

import { useEffect } from 'react';

// Shared by every overlay, so overlapping ones can open and close in any order.
let locks = 0;
let originalOverflow = '';

/**
 * Stops the page behind an overlay scrolling while `locked` is true. The page scrolls
 * again once the last overlay lets go. Always use this instead of setting
 * `document.body.style.overflow`: overlays that each save and restore it leave the page
 * stuck when one opens before another has closed.
 */
export function useScrollLock(locked) {
  useEffect(() => {
    if (!locked) return undefined;
    if (locks === 0) {
      originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    locks += 1;
    return () => {
      locks -= 1;
      if (locks === 0) document.body.style.overflow = originalOverflow;
    };
  }, [locked]);
}
