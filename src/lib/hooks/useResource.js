'use client';

import { startTransition, useCallback, useEffect, useRef, useState } from 'react';

/**
 * Minimal client data loader. Fetches after mount (the admin session lives in cookies
 * on the API host, so data can only be loaded from the browser), keeps previous data
 * while a new request runs (stale-while-revalidate), and ignores superseded results.
 *
 * `loading` is derived: true until a response arrives for the current deps/reload.
 * With cacheComponents, a route hidden by <Activity> re-runs its effects when shown
 * again, so returning to a screen quietly refreshes it while still showing the data.
 *
 * @template T
 * @param {() => Promise<T>} fetcher
 * @param {Array<string | number | boolean | null | undefined>} deps  Primitive values only.
 */
export function useResource(fetcher, deps) {
  const [version, setVersion] = useState(0);
  const [state, setState] = useState({ data: undefined, error: null, key: null });
  const fetcherRef = useRef(fetcher);
  const key = `${JSON.stringify(deps)}#${version}`;

  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  useEffect(() => {
    let cancelled = false;
    fetcherRef.current().then(
      (data) => {
        if (!cancelled) startTransition(() => setState({ data, error: null, key }));
      },
      (error) => {
        if (!cancelled) startTransition(() => setState((s) => ({ ...s, error, key })));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [key]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);

  /** Local optimistic update without refetching. */
  const setData = useCallback((updater) => {
    setState((s) => ({ ...s, data: typeof updater === 'function' ? updater(s.data) : updater }));
  }, []);

  const settled = state.key === key;
  return {
    data: state.data,
    error: settled ? state.error : null,
    loading: !settled,
    reload,
    setData,
  };
}
