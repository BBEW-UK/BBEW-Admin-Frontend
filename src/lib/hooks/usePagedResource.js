'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { useResource } from './useResource';

/**
 * A cursor-paginated list (the API's `meta.nextCursor`). Loads the first page like
 * useResource; `loadMore()` appends the next one. Changing `deps` (filters, search)
 * starts again from the first page, and a page that arrives for old filters is dropped.
 *
 * @template T
 * @param {(cursor?: string) => Promise<{ items: T[], nextCursor: string | null }>} fetchPage
 * @param {Array<string | number | boolean | null | undefined>} deps  Primitive values only.
 */
export function usePagedResource(fetchPage, deps) {
  const resource = useResource(() => fetchPage(undefined), deps);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState(null);
  const key = JSON.stringify(deps);
  const currentKey = useRef(key);
  useEffect(() => {
    currentKey.current = key;
  }, [key]);

  const { data, setData } = resource;
  const nextCursor = data?.nextCursor ?? null;

  const loadMore = useCallback(async () => {
    if (!nextCursor) return;
    const started = key;
    setLoadingMore(true);
    setLoadMoreError(null);
    try {
      const page = await fetchPage(nextCursor);
      if (started !== currentKey.current) return;
      setData((current) => {
        const seen = new Set(current.items.map((item) => item.id ?? item.user?.id));
        const fresh = page.items.filter((item) => !seen.has(item.id ?? item.user?.id));
        return { items: [...current.items, ...fresh], nextCursor: page.nextCursor };
      });
    } catch (error) {
      if (started === currentKey.current) setLoadMoreError(error);
    } finally {
      setLoadingMore(false);
    }
  }, [fetchPage, key, nextCursor, setData]);

  /** Optimistic edit of the loaded items (e.g. after a status change). */
  const setItems = useCallback(
    (updater) => setData((current) => (current ? { ...current, items: updater(current.items) } : current)),
    [setData],
  );

  return {
    ...resource,
    items: data?.items,
    hasMore: Boolean(nextCursor),
    loadMore,
    loadingMore,
    loadMoreError,
    setItems,
  };
}
