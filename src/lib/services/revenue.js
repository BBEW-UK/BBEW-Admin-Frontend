import { delay } from '@/lib/mock/delay';
import { creditNotes, dailySeries, orders, revenueEntries } from '@/lib/mock/revenue';
import { fromPennies, pennies } from '@/lib/mock/seed';

import { defineService } from './service';

const KEYS = ['orderRevenue', 'manualRevenue', 'refunds', 'netRevenue', 'vat', 'cogs', 'discounts', 'trade', 'regular', 'guest'];

/** Sum a set of daily rows into one row (pennies inside, decimal strings out). */
function total(rows) {
  const out = Object.fromEntries(KEYS.map((k) => [k, 0]));
  let count = 0;
  for (const r of rows) {
    count += r.orders;
    for (const k of KEYS) out[k] += pennies(r[k]);
  }
  const net = out.netRevenue;
  const profit = net - out.cogs;
  return {
    orders: count,
    ...Object.fromEntries(KEYS.map((k) => [k, fromPennies(out[k])])),
    grossSales: fromPennies(out.orderRevenue + out.manualRevenue + out.discounts),
    grossProfit: fromPennies(profit),
    marginPercent: net ? Math.round((profit / net) * 1000) / 10 : 0,
    netIncVat: fromPennies(net + out.vat),
    averageOrder: count ? fromPennies(Math.round(out.orderRevenue / count)) : '0.00',
  };
}
const change = (now, before) => (pennies(before) ? Math.round(((pennies(now) - pennies(before)) / pennies(before)) * 1000) / 10 : null);

const mock = {
  /** Period summary with the previous period for comparison (design 136). */
  async overview({ days = 30 } = {}) {
    await delay(300);
    const current = dailySeries.slice(-days);
    const prior = dailySeries.slice(-days * 2, -days);
    const c = total(current);
    const p = total(prior);
    return {
      ...c,
      changePercent: change(c.netRevenue, p.netRevenue),
      grossChangePercent: change(c.grossSales, p.grossSales),
      prior: p,
      trend: current.map((r) => ({ label: r.date.slice(5).split('-').reverse().join('/'), value: Number(r.netRevenue) })),
    };
  },
  /** One day with an hourly split and the 14 days before it (design 137). */
  async daily(date) {
    await delay(260);
    const index = date ? dailySeries.findIndex((r) => r.date === date) : dailySeries.length - 1;
    const i = index === -1 ? dailySeries.length - 1 : index;
    const day = dailySeries[i];
    const shape = [0, 0, 0, 0, 0, 0, 1, 3, 6, 8, 9, 9, 8, 9, 11, 9, 8, 6, 4, 2, 1, 1, 0, 0];
    const sum = shape.reduce((a, b) => a + b, 0);
    const hourly = shape.map((w, h) => ({ label: `${String(h).padStart(2, '0')}:00`, value: Math.round((Number(day.netRevenue) * w) / sum) }));
    return { day: { ...day, ...total([day]) }, previous: dailySeries[i - 1] ? total([dailySeries[i - 1]]) : null, hourly, rows: dailySeries.slice(Math.max(0, i - 13), i + 1).reverse().map((r) => ({ ...r, ...total([r]), date: r.date })) };
  },
  /** Months, newest first (design 138). */
  async monthly() {
    await delay(260);
    const groups = {};
    for (const r of dailySeries) (groups[r.date.slice(0, 7)] ??= []).push(r);
    return Object.entries(groups).map(([month, rows]) => ({ id: month, month, ...total(rows) })).reverse();
  },
  /** UK financial years (April to March), newest first (design 139). */
  async yearly() {
    await delay(260);
    const groups = {};
    for (const r of dailySeries) {
      const [y, m] = r.date.split('-').map(Number);
      const fy = m >= 4 ? `${y}/${String(y + 1).slice(2)}` : `${y - 1}/${String(y).slice(2)}`;
      (groups[fy] ??= []).push(r);
    }
    return Object.entries(groups).map(([fy, rows]) => ({ id: fy, year: `FY ${fy}`, days: rows.length, ...total(rows) })).reverse();
  },
  /** Revenue per customer from orders and posted manual entries (designs 140, 141). */
  async customers(type) {
    await delay(300);
    const map = new Map();
    const row = (c) => {
      if (!map.has(c.id)) map.set(c.id, { id: c.id, customer: c, orders: 0, order: 0, manual: 0, refunds: 0 });
      return map.get(c.id);
    };
    for (const o of orders.filter((x) => x.customer.type === type && x.status !== 'CANCELLED')) {
      const r = row(o.customer);
      r.orders += 1;
      r.order += pennies(o.netExVat);
      if (['REFUNDED', 'PARTIALLY_REFUNDED'].includes(o.paymentStatus)) r.refunds += Math.round(pennies(o.netExVat) * (o.paymentStatus === 'REFUNDED' ? 1 : 0.3));
    }
    for (const e of revenueEntries.filter((x) => x.customerType === type && x.status === 'POSTED')) row(e.customer).manual += pennies(e.net);
    return [...map.values()]
      .map((r) => {
        const net = r.order + r.manual - r.refunds;
        return { id: r.id, customer: r.customer, orders: r.orders, orderRevenue: fromPennies(r.order), manualRevenue: fromPennies(r.manual), refunds: fromPennies(r.refunds), netRevenue: fromPennies(net), grossProfit: fromPennies(Math.round(net * 0.31)) };
      })
      .sort((a, b) => pennies(b.netRevenue) - pennies(a.netRevenue));
  },
  /** Ledger rows for the report builder (design 142): orders, manual entries, credit notes. */
  async ledger({ scope = 'ALL' } = {}) {
    await delay(300);
    const rows = [
      ...orders.filter((o) => o.paymentStatus === 'PAID').map((o) => ({ id: o.id, kind: 'ORDER', reference: `#${o.orderNumber}`, href: `/orders/view?id=${o.id}`, customer: o.customer, date: o.placedAt, net: o.netExVat, vat: o.vatAmount, gross: o.totalIncVat })),
      ...revenueEntries.filter((e) => e.status === 'POSTED').map((e) => ({ id: e.id, kind: 'ENTRY', reference: e.reference, href: `/revenue-entries/view?id=${e.id}`, customer: e.customer, date: e.recognitionDate, net: e.net, vat: e.vat, gross: e.gross })),
      ...creditNotes.filter((c) => ['ISSUED', 'APPLIED'].includes(c.status)).map((c) => ({ id: c.id, kind: 'CREDIT_NOTE', reference: c.number, href: `/credit-notes/view?id=${c.id}`, customer: c.customer, date: c.issuedAt, net: fromPennies(-pennies(c.subtotalExVat)), vat: fromPennies(-pennies(c.vatAmount)), gross: fromPennies(-pennies(c.totalIncVat)) })),
    ];
    return rows.filter((r) => scope === 'ALL' || r.kind === scope || r.customer.type === scope).sort((a, b) => b.date.localeCompare(a.date));
  },
};

export const revenueService = defineService({ module: 'Revenue', phase: 'Phase 7', mock });
