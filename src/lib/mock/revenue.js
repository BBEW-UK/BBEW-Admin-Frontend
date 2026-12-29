import { creditNotes, orders } from './commerce';
import { createSeed, fromPennies, MOCK_NOW } from './seed';

/**
 * Revenue: a daily revenue series for the reports (designs 136–142). The series is sample data (24 months) until the reporting API exists;
 * screens mark it as such. Amounts are decimal strings; pennies are used only here.
 */
const s = createSeed(20261221);
const DAY = 86400000;

/** Daily series for 24 months (sample). */
export const dailySeries = Array.from({ length: 730 }, (_, i) => {
  const date = new Date(MOCK_NOW - (729 - i) * DAY);
  const dow = date.getUTCDay();
  const season = 1 + 0.18 * Math.sin(((date.getUTCMonth() + 1) / 12) * Math.PI * 2);
  const growth = 0.8 + (i / 730) * 0.35;
  const weekday = dow === 0 ? 0.25 : dow === 6 ? 0.45 : 1;
  const base = 6500 * season * growth * weekday * (0.85 + s.rand() * 0.3);
  const orderCount = Math.max(1, Math.round(base / 95));
  const order = Math.round(base * 100);
  const refunds = s.chance(0.3) ? Math.round(order * (0.01 + s.rand() * 0.03)) : 0;
  const net = order - refunds;
  const tradeShare = 0.55 + s.rand() * 0.1;
  const guestShare = 0.04 + s.rand() * 0.02;
  return {
    date: date.toISOString().slice(0, 10),
    orders: orderCount,
    orderRevenue: fromPennies(order),
    refunds: fromPennies(refunds),
    netRevenue: fromPennies(net),
    vat: fromPennies(Math.round(net * 0.2)),
    cogs: fromPennies(Math.round(net * (0.66 + s.rand() * 0.04))),
    discounts: fromPennies(Math.round(order * 0.045)),
    trade: fromPennies(Math.round(net * tradeShare)),
    guest: fromPennies(Math.round(net * guestShare)),
    regular: fromPennies(net - Math.round(net * tradeShare) - Math.round(net * guestShare)),
  };
});

export { creditNotes, orders };
