import { IS_MOCK } from '@/lib/config';
import { orders, returns } from '@/lib/mock/commerce';
import { delay } from '@/lib/mock/delay';
import { stockOf, stockTotals } from '@/lib/mock/inventory';
import { fromPennies, MOCK_NOW, pennies } from '@/lib/mock/seed';
import { mockStore } from '@/lib/mock/store';

import { defineService } from './service';

/**
 * What sells: products and categories by revenue, and the figures of chosen products.
 *
 *   trending({ days, limit })  → { products: ProductSales[], categories: CategorySales[] }
 *   products({ ids, days })    → { total, products: ProductFigures[] }
 *   categories({ days })       → CategorySales[] (every category; a category counts its subcategories)
 *
 * Revenue is net of VAT and discounts, from orders that were not cancelled and are not
 * waiting for payment.
 *
 * The API's reports give only top products for a period (Phase 7), so this is mock only
 * (docs/backend-review.md) and the panels stay hidden in live mode.
 */
export const ANALYTICS_AVAILABLE = IS_MOCK;

/** The sample orders reach back 60 days, so that is the longest period. */
export const SALES_PERIODS = [
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
  { value: '60', label: 'Last 60 days' },
];

const DAY = 86400000;
const catalogue = () => mockStore.catalogue;

/** Order lines sold in the last `days` days. */
function soldLines(days) {
  return orders
    .filter((o) => o.status !== 'CANCELLED' && o.paymentStatus !== 'AWAITING_PAYMENT')
    .filter((o) => {
      const age = (MOCK_NOW - Date.parse(o.placedAt)) / DAY;
      return age >= 0 && age < days;
    })
    .flatMap((o) => o.lines.map((l) => ({ ...l, orderId: o.id, trade: o.customer.type === 'TRADE' })));
}

const emptySales = () => ({ revenue: 0, trade: 0, retail: 0, discounts: 0, units: 0, orderIds: new Set() });

function add(sales, line) {
  const net = pennies(line.lineTotalExVat);
  sales.revenue += net;
  sales[line.trade ? 'trade' : 'retail'] += net;
  sales.discounts += pennies(line.discountExVat);
  sales.units += line.quantity;
  sales.orderIds.add(line.orderId);
}

/** Sales per key; `keysOf(line)` says what a line counts towards. */
function salesBy(lines, keysOf) {
  const map = new Map();
  for (const line of lines) {
    for (const key of keysOf(line)) {
      if (!map.has(key)) map.set(key, emptySales());
      add(map.get(key), line);
    }
  }
  return map;
}

const salesDto = (sales = emptySales()) => ({
  revenueExVat: fromPennies(sales.revenue),
  tradeRevenueExVat: fromPennies(sales.trade),
  retailRevenueExVat: fromPennies(sales.retail),
  discountsExVat: fromPennies(sales.discounts),
  units: sales.units,
  orders: sales.orderIds.size,
});

/** A category and the ones above it. */
function withAncestors(categoryId) {
  const out = [];
  let current = catalogue().categories.find((c) => c.id === categoryId);
  while (current) {
    out.push(current.id);
    current = catalogue().categories.find((c) => c.id === current.parentId);
  }
  return out;
}

const productOf = (id) => catalogue().products.find((p) => p.id === id);
const productDto = (p) => ({
  id: p.id,
  sku: p.sku,
  name: p.name,
  imageUrl: [...p.images].sort((a, b) => a.sortOrder - b.sortOrder)[0]?.url ?? null,
  category: catalogue().categories.find((c) => c.id === p.primaryCategoryId)?.name ?? null,
});

function productSales(days) {
  const keys = (l) => [l.productId];
  return salesBy(soldLines(days), keys);
}

function categorySales(days) {
  const keys = (l) => withAncestors(productOf(l.productId)?.primaryCategoryId);
  const now = salesBy(soldLines(days), keys);
  const { categories, products } = catalogue();
  // A product listed in several categories counts once in each branch.
  const branches = products.map((p) => new Set([p.primaryCategoryId, ...p.additionalCategoryIds].filter(Boolean).flatMap(withAncestors)));
  const below = (id) => categories.filter((c) => c.parentId === id).reduce((n, c) => n + 1 + below(c.id), 0);
  return categories.map((c) => ({
    id: c.id,
    name: c.name,
    parentId: c.parentId,
    productCount: branches.filter((b) => b.has(c.id)).length,
    subcategoryCount: below(c.id),
    ...salesDto(now.get(c.id)),
  }));
}

const byRevenue = (a, b) => pennies(b.revenueExVat) - pennies(a.revenueExVat) || a.name.localeCompare(b.name);
const sold = (row) => pennies(row.revenueExVat) > 0;

const mock = {
  async trending({ days = 30, limit = 5 } = {}) {
    await delay(280);
    const now = productSales(days);
    return {
      products: catalogue().products.map((p) => ({ ...productDto(p), ...salesDto(now.get(p.id)) })).filter(sold).sort(byRevenue).slice(0, limit),
      // Where products are filed, not the departments above them: those would always lead.
      categories: categorySales(days).filter((c) => c.subcategoryCount === 0 && sold(c)).sort(byRevenue).slice(0, limit),
    };
  },

  async products({ ids, days = 30 }) {
    await delay(320);
    const now = productSales(days);
    const chosen = ids.map(productOf).filter(Boolean);
    const since = MOCK_NOW - days * DAY;
    const returned = returns.filter((r) => r.status !== 'REJECTED' && Date.parse(r.requestedAt) >= since);
    const rows = chosen.map((p) => {
      const back = returned.flatMap((r) => r.lines.filter((l) => l.productId === p.id));
      const stock = stockTotals(stockOf(p));
      return {
        ...productDto(p),
        ...salesDto(now.get(p.id)),
        discountPercent: p.discountPercent ?? null,
        stock: { available: stock.available, status: stock.status },
        returnOrders: back.length,
        returnedUnits: back.reduce((n, l) => n + l.returnQuantity, 0),
        returnValueExVat: fromPennies(back.reduce((n, l) => n + pennies(l.unitPriceExVat) * l.returnQuantity, 0)),
      };
    });
    // Orders are counted once however many of the products they hold.
    const chosenIds = new Set(chosen.map((p) => p.id));
    const all = (map) => {
      const list = [...map].filter(([id]) => chosenIds.has(id)).map(([, sales]) => sales);
      const sum = (key) => list.reduce((n, sales) => n + sales[key], 0);
      return { revenue: sum('revenue'), trade: sum('trade'), retail: sum('retail'), discounts: sum('discounts'), units: sum('units'), orderIds: new Set(list.flatMap((sales) => [...sales.orderIds])) };
    };
    return {
      total: {
        ...salesDto(all(now)),
        stockAvailable: rows.reduce((n, r) => n + r.stock.available, 0),
        stockProblems: rows.filter((r) => r.stock.status !== 'IN_STOCK').length,
        returnOrders: returned.filter((r) => r.lines.some((l) => chosenIds.has(l.productId))).length,
        returnedUnits: rows.reduce((n, r) => n + r.returnedUnits, 0),
        returnValueExVat: fromPennies(rows.reduce((n, r) => n + pennies(r.returnValueExVat), 0)),
      },
      products: rows.sort(byRevenue),
    };
  },

  async categories({ days = 30 } = {}) {
    await delay(280);
    return categorySales(days);
  },
};

export const analyticsService = defineService({ module: 'Sales analytics', phase: 'Phase 7', mock });
