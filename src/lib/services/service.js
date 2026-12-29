import { ApiNotAvailableError, errorMessage } from '@/lib/api/errors';
import { IS_MOCK } from '@/lib/config';

/**
 * Chooses a module's implementation for the configured mode.
 *
 * Live mode: modules whose backend API does not exist yet throw ApiNotAvailableError,
 * which screens render as a "waiting on backend" state. When a module's API ships,
 * add a `live` implementation (calling apiRequest) and pass it here.
 *
 * @template T
 * @param {{ module: string, phase: string, mock: T, live?: T }} options
 * @returns {T}
 */
export function defineService({ module, phase, mock, live }) {
  if (IS_MOCK) return mock;
  if (live) return live;
  return new Proxy(
    {},
    {
      get: () => async () => {
        throw new ApiNotAvailableError({ module, phase });
      },
    },
  );
}

/**
 * Runs one change per id, one after another, so a refusal never stops the rest. Used for
 * bulk actions the API has no single request for.
 * @param {string[]} ids @param {(id: string) => Promise<unknown>} change
 * @returns {Promise<{ updated: string[], failed: Array<{ id: string, message: string }> }>}
 */
export async function eachOf(ids, change) {
  const updated = [];
  const failed = [];
  for (const id of ids) {
    try {
      await change(id);
      updated.push(id);
    } catch (error) {
      failed.push({ id, message: errorMessage(error) });
    }
  }
  return { updated, failed };
}

/** Deep copy so callers cannot mutate the mock store by accident. */
export const clone = (value) => structuredClone(value);

/**
 * Cursor pagination for mock lists, shaped like the API's `meta.nextCursor` (the id of
 * the last item on the page; null on the last page).
 * @template T
 * @param {T[]} list
 * @param {{ limit?: number, cursor?: string }} [page]
 * @returns {{ items: T[], nextCursor: string | null }}
 */
export function paginate(list, { limit = 25, cursor } = {}) {
  const start = cursor ? list.findIndex((item) => item.id === cursor) + 1 : 0;
  const items = list.slice(start, start + limit);
  const more = start + limit < list.length;
  return { items, nextCursor: more ? items.at(-1)?.id ?? null : null };
}

/** `{ data, meta }` from apiRequest(…, { withMeta: true }) → `{ items, nextCursor }`. */
export function toPage({ data, meta }) {
  return { items: data ?? [], nextCursor: meta?.nextCursor ?? null };
}

/**
 * True when `iso` falls within the last `days` days of `now`. For summaries worked out in
 * services (they run in effects, never during render, so reading the clock is fine).
 */
export function withinDays(iso, days, now = Date.now()) {
  return Boolean(iso) && now - Date.parse(iso) <= days * 86_400_000;
}
