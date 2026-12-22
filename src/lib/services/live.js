import { apiRequest, toQuery } from '@/lib/api/http';

/**
 * Helpers for live services whose API pages by number (`{ items, page, pageSize, total }`).
 */

/** Rows a list screen loads at most in live mode: 5 pages of 100. */
export const LIVE_LIST_LIMIT = 500;

/**
 * Reads pages until the last one or LIVE_LIST_LIMIT rows. List screens filter, sort and
 * select on whole arrays, so live lists hand them every row they can.
 * @param {string} path
 * @param {Record<string, unknown>} [params]
 * @param {{ pageSize?: number, limit?: number }} [options]
 */
export async function collectPages(path, params = {}, { pageSize = 100, limit = LIVE_LIST_LIMIT } = {}) {
  const items = [];
  for (let page = 1; items.length < limit; page += 1) {
    const data = await apiRequest(`${path}${toQuery({ ...params, page, pageSize })}`);
    items.push(...data.items);
    if (data.items.length === 0 || page * data.pageSize >= data.total) break;
  }
  return items.slice(0, limit);
}

/** How many rows match, from a one-row page. */
export async function countOf(path, params = {}) {
  const data = await apiRequest(`${path}${toQuery({ ...params, page: 1, pageSize: 1 })}`);
  return data.total;
}

let staffNames = null;

/**
 * Staff names by user id, for notes and history that carry only `actorUserId`. Read once
 * per page session; without staff:VIEW (or on any error) the map is empty and callers
 * show "Staff member".
 * @returns {Promise<Map<string, string>>}
 */
export function staffNameLookup() {
  staffNames ??= (async () => {
    const names = new Map();
    try {
      let cursor;
      for (let page = 0; page < 20; page += 1) {
        const { data, meta } = await apiRequest(`/admin/staff${toQuery({ limit: 100, cursor })}`, { withMeta: true });
        for (const m of data ?? []) names.set(m.user.id, [m.user.firstName, m.user.lastName].filter(Boolean).join(' ') || m.user.email);
        cursor = meta?.nextCursor;
        if (!cursor) break;
      }
    } catch {
      // No permission or no connection: fall back to "Staff member".
    }
    return names;
  })();
  return staffNames;
}

/** Who did something, from an API actor. */
export function actorName(names, { actorType, actorUserId }, customerName = 'Customer') {
  if (actorType === 'CUSTOMER') return customerName;
  if (actorType === 'SYSTEM') return 'System';
  return names.get(actorUserId) ?? 'Staff member';
}
