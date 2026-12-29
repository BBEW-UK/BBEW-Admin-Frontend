'use client';

import { useEffect, useState } from 'react';

import { errorMessage } from '@/lib/api/errors';

export const PAGE_SIZE = 10;

/** The chosen page, back to the first whenever `resetKey` (tab, search, filters) changes. */
function usePageNumber(resetKey) {
  const [state, setState] = useState({ key: resetKey, page: 1 });
  const page = state.key === resetKey ? state.page : 1;
  return [page, (next) => setState({ key: resetKey, page: next })];
}

/**
 * Numbered pages over a list that is already loaded in full.
 * `rows` is the current page; spread `pagination` into <Pagination>.
 * @param {any[] | undefined} all
 * @param {{ resetKey?: string, size?: number }} [options]
 */
export function usePages(all, { resetKey = '', size = PAGE_SIZE } = {}) {
  const [wanted, onPage] = usePageNumber(resetKey);
  const total = all?.length ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / size));
  // A list can shrink under the reader (a delete, an approval): stay on the last page.
  const page = Math.min(wanted, pageCount);
  const start = (page - 1) * size;
  const rows = all?.slice(start, start + size);
  return { rows, pagination: { page, pageCount, from: start + 1, to: start + (rows?.length ?? 0), total, onPage } };
}

/**
 * Numbered pages over a cursor list (`usePagedResource`). The API only gives the next
 * cursor, so later pages are loaded as they are reached. `total`, when a count is known,
 * lists every page number up front; otherwise the count reads "25+".
 * @param {ReturnType<typeof import('./usePagedResource').usePagedResource>} resource
 * @param {{ resetKey?: string, size?: number, total?: number }} [options]
 */
export function useCursorPages(resource, { resetKey = '', size = PAGE_SIZE, total: known } = {}) {
  const { items, hasMore, loadMore, loadingMore, loadMoreError, loading } = resource;
  const [wanted, onPage] = usePageNumber(resetKey);
  const loaded = items?.length ?? 0;
  const total = hasMore ? Math.max(known ?? 0, loaded) : loaded;
  const more = hasMore && !(known > loaded);
  const pageCount = Math.max(1, Math.ceil(total / size));
  const page = hasMore ? wanted : Math.min(wanted, pageCount);
  const short = !loading && hasMore && page * size > loaded;

  useEffect(() => {
    if (short && !loadingMore && !loadMoreError) loadMore();
  }, [short, loadingMore, loadMoreError, loadMore]);

  // While the page is still loading, keep showing the last one that has rows.
  const shown = Math.min(page, Math.max(1, Math.ceil(loaded / size)));
  const start = (shown - 1) * size;
  const rows = items?.slice(start, start + size);
  return {
    rows,
    pagination: {
      page: shown,
      pageCount: Math.max(pageCount, shown),
      from: start + 1,
      to: start + (rows?.length ?? 0),
      total,
      more,
      loading: short && !loadMoreError,
      error: loadMoreError && short ? errorMessage(loadMoreError) : null,
      onPage: (next) => {
        onPage(next);
        if (loadMoreError) loadMore();
      },
    },
  };
}
