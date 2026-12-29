import { MOCK_NOW } from './seed';

const DAY = 86_400_000;

/** How much later than their usual gap between orders a customer may be. */
export const DORMANT_ALLOWANCE = 0.15;
/** One gap says little about a habit; two orders give the first one. */
const MIN_ORDERS = 2;

/**
 * Whether a customer has gone quiet, by their own ordering habit: the average gap between
 * their orders, plus 15%. Someone who orders about every 30 days is dormant once 34.5 days
 * pass without an order. It is information for staff only: the account stays usable.
 *
 * @param {string[]} placedAt order dates (any order, cancelled orders left out)
 * @returns {{ averageDays: number, daysSince: number, overdueDays: number, lastOrderAt: string } | null}
 *   null when they are not dormant, or have too few orders to have a habit.
 */
export function dormancyOf(placedAt, now = MOCK_NOW) {
  if (placedAt.length < MIN_ORDERS) return null;
  const times = placedAt.map((iso) => Date.parse(iso)).sort((a, b) => a - b);
  const last = times.at(-1);
  // Orders placed on the same day are one visit, not a habit of ordering every few minutes.
  const average = Math.max(DAY, (last - times[0]) / (times.length - 1));
  const allowed = average * (1 + DORMANT_ALLOWANCE);
  const since = now - last;
  if (since <= allowed) return null;
  return {
    averageDays: Math.round(average / DAY),
    daysSince: Math.floor(since / DAY),
    overdueDays: Math.max(1, Math.round((since - average) / DAY)),
    lastOrderAt: new Date(last).toISOString(),
  };
}
