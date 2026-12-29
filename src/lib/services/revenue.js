import { delay } from '@/lib/mock/delay';
import { creditNotes, dailySeries, orders } from '@/lib/mock/revenue';
import { fromPennies, MOCK_NOW, pennies } from '@/lib/mock/seed';
import { mockStore } from '@/lib/mock/store';

import { defineService } from './service';

const KEYS = ['orderRevenue', 'refunds', 'netRevenue', 'vat', 'cogs', 'discounts', 'trade', 'regular', 'guest'];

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
    grossSales: fromPennies(out.orderRevenue + out.discounts),
    grossProfit: fromPennies(profit),
    marginPercent: net ? Math.round((profit / net) * 1000) / 10 : 0,
    netIncVat: fromPennies(net + out.vat),
    averageOrder: count ? fromPennies(Math.round(out.orderRevenue / count)) : '0.00',
  };
}

/** Splits pennies by weight; the largest share takes the rounding, so the parts add up. */
function allocate(amount, rows) {
  const whole = rows.reduce((n, r) => n + r.weight, 0);
  if (!whole) return [];
  const parts = rows.map((r) => ({ ...r, pennies: Math.round((amount * r.weight) / whole) })).sort((a, b) => b.pennies - a.pennies);
  parts[0].pennies += amount - parts.reduce((n, r) => n + r.pennies, 0);
  return parts.map(({ weight: _weight, pennies: p, ...r }) => ({ ...r, netRevenue: fromPennies(p) }));
}

/** The sample orders reach back 60 days; longer periods use the same product mix. */
const MIX_DAYS = 60;

const mock = {
  /**
   * Net revenue of the period by main category, subcategory and product. The split follows
   * the products in the orders, and each list adds up to the period's net revenue.
   */
  async breakdown({ days = 30, products: limit = 8 } = {}) {
    await delay(300);
    const net = pennies(total(dailySeries.slice(-days)).netRevenue);
    const since = MOCK_NOW - Math.min(days, MIX_DAYS) * 86400000;
    const { products, categories } = mockStore.catalogue;
    const [byProduct, byCategory, byMain] = [new Map(), new Map(), new Map()];
    const count = (map, key, row, weight) => map.set(key, { ...row, weight: (map.get(key)?.weight ?? 0) + weight });
    for (const o of orders) {
      if (o.status === 'CANCELLED' || o.paymentStatus === 'AWAITING_PAYMENT' || Date.parse(o.placedAt) < since) continue;
      for (const l of o.lines) {
        const product = products.find((p) => p.id === l.productId);
        if (!product) continue;
        const weight = pennies(l.lineTotalExVat);
        const category = categories.find((c) => c.id === product.primaryCategoryId);
        let main = category;
        while (main?.parentId) main = categories.find((c) => c.id === main.parentId);
        count(byProduct, product.id, { id: product.id, name: product.name, sku: product.sku }, weight);
        if (category) count(byCategory, category.id, { id: category.id, name: category.name }, weight);
        if (main) count(byMain, main.id, { id: main.id, name: main.name }, weight);
      }
    }
    const ranked = [...byProduct.values()].sort((a, b) => b.weight - a.weight);
    const rest = ranked.slice(limit);
    const top = ranked.slice(0, limit);
    const allProducts = allocate(net, rest.length ? [...top, { id: null, name: `${rest.length} other products`, weight: rest.reduce((n, r) => n + r.weight, 0) }] : top);
    return {
      mainCategories: allocate(net, [...byMain.values()]),
      categories: allocate(net, [...byCategory.values()]),
      // "Other products" is not a product, so it goes last whatever its size.
      products: [...allProducts.filter((r) => r.id), ...allProducts.filter((r) => !r.id)],
    };
  },
  /** Period summary (design 136). */
  async overview({ days = 30 } = {}) {
    await delay(300);
    const current = dailySeries.slice(-days);
    const c = total(current);
    return {
      ...c,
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
  /** Revenue per customer from orders (designs 140, 141). */
  async customers(type) {
    await delay(300);
    const map = new Map();
    const row = (c) => {
      if (!map.has(c.id)) map.set(c.id, { id: c.id, customer: c, orders: 0, order: 0, refunds: 0 });
      return map.get(c.id);
    };
    for (const o of orders.filter((x) => x.customer.type === type && x.status !== 'CANCELLED')) {
      const r = row(o.customer);
      r.orders += 1;
      r.order += pennies(o.netExVat);
      if (o.refundStatus !== 'NONE') r.refunds += Math.round(pennies(o.netExVat) * (o.refundStatus === 'REFUNDED' ? 1 : 0.3));
    }
    return [...map.values()]
      .map((r) => {
        const net = r.order - r.refunds;
        return { id: r.id, customer: r.customer, orders: r.orders, orderRevenue: fromPennies(r.order), refunds: fromPennies(r.refunds), netRevenue: fromPennies(net), grossProfit: fromPennies(Math.round(net * 0.31)) };
      })
      .sort((a, b) => pennies(b.netRevenue) - pennies(a.netRevenue));
  },
  /** Ledger rows for the report builder (design 142): orders and credit notes. */
  async ledger({ scope = 'ALL' } = {}) {
    await delay(300);
    const rows = [
      ...orders.filter((o) => o.paymentStatus === 'PAID').map((o) => ({ id: o.id, kind: 'ORDER', reference: o.orderNumber, href: `/orders/view?id=${o.id}`, customer: o.customer, date: o.placedAt, net: o.netExVat, vat: o.vatAmount, gross: o.totalIncVat })),
      ...creditNotes.filter((c) => ['ISSUED', 'APPLIED'].includes(c.status)).map((c) => ({ id: c.id, kind: 'CREDIT_NOTE', reference: c.number, href: `/credit-notes/view?id=${c.id}`, customer: c.customer, date: c.issuedAt, net: fromPennies(-pennies(c.subtotalExVat)), vat: fromPennies(-pennies(c.vatAmount)), gross: fromPennies(-pennies(c.totalIncVat)) })),
    ];
    return rows.filter((r) => scope === 'ALL' || r.kind === scope || r.customer.type === scope).sort((a, b) => b.date.localeCompare(a.date));
  },
};

export const revenueService = defineService({ module: 'Revenue', phase: 'Phase 7', mock });
