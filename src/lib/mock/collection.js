import { ApiError } from '@/lib/api/errors';

import { delay } from './delay';

/**
 * A mutable in-memory collection behind a mock service: list with tab, search, filters
 * and sort; get; counts per tab; create, update and remove. Changes last for the page
 * session, like the other mock modules.
 *
 * @template T
 * @param {T[]} seed
 * @param {{
 *   tabs?: Record<string, (item: T) => boolean>,   // tab value → predicate ('ALL' is implied)
 *   search?: (item: T) => string,                  // text the search box matches
 *   sorts?: Record<string, (a: T, b: T) => number>, // sort value → comparator
 *   key?: (item: T) => string,
 * }} options
 */
export function createCollection(seed, { tabs = {}, search, sorts = {}, key = (item) => item.id } = {}) {
  const items = structuredClone(seed);
  const copy = (value) => structuredClone(value);

  function select({ tab = 'ALL', q = '', filters = {}, sort } = {}) {
    const needle = q.trim().toLowerCase();
    let result = items.filter((item) => {
      if (tab !== 'ALL' && tabs[tab] && !tabs[tab](item)) return false;
      if (needle && search && !search(item).toLowerCase().includes(needle)) return false;
      for (const [field, value] of Object.entries(filters)) {
        if (value === undefined || value === null || value === '' || value === 'ALL') continue;
        const actual = typeof field === 'string' && field.includes('.') ? field.split('.').reduce((o, k) => o?.[k], item) : item[field];
        if (typeof value === 'function' ? !value(item) : actual !== value) return false;
      }
      return true;
    });
    if (sort && sorts[sort]) result = [...result].sort(sorts[sort]);
    return result;
  }

  return {
    items,
    select,
    /** @param {{ tab?: string, q?: string, filters?: Record<string, unknown>, sort?: string }} [query] */
    async list(query) {
      await delay(320);
      return copy(select(query));
    },
    async get(id) {
      await delay(260);
      const found = items.find((item) => key(item) === id);
      if (!found) throw new ApiError({ code: 'NOT_FOUND', message: 'That record no longer exists.', status: 404 });
      return copy(found);
    },
    /** Count per tab for the current search and filters. */
    async counts({ q = '', filters = {} } = {}) {
      await delay(200);
      const out = { ALL: select({ q, filters }).length };
      for (const tab of Object.keys(tabs)) out[tab] = select({ tab, q, filters }).length;
      return out;
    },
    async update(id, patch) {
      await delay(380);
      const index = items.findIndex((item) => key(item) === id);
      if (index === -1) throw new ApiError({ code: 'NOT_FOUND', message: 'That record no longer exists.', status: 404 });
      items[index] = { ...items[index], ...(typeof patch === 'function' ? patch(copy(items[index])) : patch) };
      return copy(items[index]);
    },
    async create(item) {
      await delay(420);
      items.unshift(item);
      return copy(item);
    },
    async remove(id) {
      await delay(300);
      const index = items.findIndex((item) => key(item) === id);
      if (index !== -1) items.splice(index, 1);
    },
  };
}
