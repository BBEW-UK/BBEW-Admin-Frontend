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

const LOOKUP_TTL_MS = 60_000;
let orderLookupCache = null;

/**
 * Customer and invoice by order id. Payments and refunds from the API carry only the
 * order's id and reference, so their lists read names and invoice numbers from the latest
 * orders and invoices (LIVE_LIST_LIMIT each). Best effort: without orders:VIEW or
 * invoices:VIEW, or for older orders, the entry is missing and screens show "—". Kept for
 * a minute; `fresh` skips that.
 * @param {{ fresh?: boolean }} [options]
 * @returns {Promise<Map<string, { customer?: object, invoice?: { id: string, reference: string } }>>}
 */
export function orderLookup({ fresh = false } = {}) {
  if (!fresh && orderLookupCache && Date.now() - orderLookupCache.at < LOOKUP_TTL_MS) return orderLookupCache.promise;
  const promise = (async () => {
    const [orders, invoices] = await Promise.all([collectPages('/admin/orders').catch(() => []), collectPages('/admin/invoices').catch(() => [])]);
    const map = new Map(orders.map((o) => [o.id, { customer: liveCustomer(o) }]));
    for (const i of invoices) {
      const entry = map.get(i.orderId) ?? { customer: liveCustomer(i) };
      map.set(i.orderId, { ...entry, invoice: { id: i.id, reference: i.reference } });
    }
    return map;
  })();
  orderLookupCache = { at: Date.now(), promise };
  return promise;
}

/** The account on an API row, in the screens' customer shape. `type` is null when the API gives none. */
export function liveCustomer({ accountId, accountName, accountType }) {
  return { id: accountId, name: accountName, company: null, code: null, email: null, type: accountType ? (accountType === 'TRADE' ? 'TRADE' : 'REGULAR') : null, accountType: accountType ?? null };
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
