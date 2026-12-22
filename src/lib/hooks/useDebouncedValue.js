'use client';

import { useEffect, useState } from 'react';

/** `value`, updated only after it has stopped changing for `ms` (for search-as-you-type). */
export function useDebouncedValue(value, ms = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}
