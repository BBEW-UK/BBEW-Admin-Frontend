'use client';

import { useCallback, useRef } from 'react';

/**
 * Idempotency keys for requests that move money. `keyFor(request)` returns the same key
 * while the request is unchanged, so trying again after a lost response returns the first
 * result instead of paying twice; a changed request gets a new key. Call `done()` once it
 * succeeds. Use from event handlers only (it makes a random value).
 */
export function useIdempotencyKey() {
  const current = useRef(null);
  const keyFor = useCallback((request) => {
    const signature = JSON.stringify(request);
    if (current.current?.signature !== signature) current.current = { signature, key: crypto.randomUUID() };
    return current.current.key;
  }, []);
  const done = useCallback(() => {
    current.current = null;
  }, []);
  return { keyFor, done };
}
