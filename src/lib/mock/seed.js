/**
 * Deterministic sample-data helpers for the mock modules. Each module creates its own
 * seeded generator, so adding records to one module never changes another's data, and
 * every load (server prerender and browser) produces the same records.
 */

/** Fixed "now" for sample data: a Friday morning, UK time. */
export const MOCK_NOW = Date.parse('2026-12-18T09:30:00.000Z');
const HOUR = 3600 * 1000;

function mulberry32(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * @param {number} seed
 */
export function createSeed(seed) {
  const rand = mulberry32(seed);
  const int = (min, max) => Math.floor(rand() * (max - min + 1)) + min;
  return {
    rand,
    int,
    chance: (p) => rand() < p,
    pick: (list) => list[Math.floor(rand() * list.length)],
    /** Several distinct items, in list order. */
    some: (list, count) => {
      const chosen = new Set();
      while (chosen.size < Math.min(count, list.length)) chosen.add(Math.floor(rand() * list.length));
      return [...chosen].sort((a, b) => a - b).map((i) => list[i]);
    },
    /** Weighted choice: [[value, weight], …]. */
    weighted: (entries) => {
      const total = entries.reduce((sum, [, w]) => sum + w, 0);
      let r = rand() * total;
      for (const [value, w] of entries) {
        r -= w;
        if (r <= 0) return value;
      }
      return entries.at(-1)[0];
    },
    /** Decimal string with two places, like the API's money values. */
    money: (min, max) => (rand() * (max - min) + min).toFixed(2),
    isoAgo: (hours) => new Date(MOCK_NOW - hours * HOUR).toISOString(),
    isoAhead: (hours) => new Date(MOCK_NOW + hours * HOUR).toISOString(),
  };
}

/** Stable UUID-shaped ids: prefix is 4 hex characters per record type. */
export const mockId = (prefix, n) => `0193f5e2-${prefix}-7000-8000-${String(n).padStart(12, '0')}`;

/** "QUO-2026-0418" style references. */
export const ref = (code, n, width = 4) => `${code}-2026-${String(n).padStart(width, '0')}`;

/** Money helpers for building mock totals (the backend does this for real). */
export const pennies = (value) => Math.round(Number(value) * 100);
export const fromPennies = (p) => (p / 100).toFixed(2);
export const sumMoney = (values) => fromPennies(values.reduce((s, v) => s + pennies(v), 0));
export const vatOf = (exVat, rate = 20) => fromPennies(Math.round((pennies(exVat) * rate) / 100));
export const addMoney = (a, b) => fromPennies(pennies(a) + pennies(b));
export const mulMoney = (unit, qty) => fromPennies(pennies(unit) * qty);
export const hoursBetween = (fromIso, toIso = new Date(MOCK_NOW).toISOString()) =>
  (Date.parse(toIso) - Date.parse(fromIso)) / HOUR;
