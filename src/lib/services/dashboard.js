import { delay } from '@/lib/mock/delay';
import { dashboardSeries, orders, products } from '@/lib/mock/data';
import { fromPennies, MOCK_NOW, sumMoney } from '@/lib/mock/seed';
import { mockStore } from '@/lib/mock/store';

import { approvalsService } from './approvals';
import { defineService } from './service';

const HOUR = 3600 * 1000;
const sum = (values) => values.reduce((total, v) => total + v, 0);
const totalRevenue = () => sumMoney(orders.filter((o) => o.status !== 'CANCELLED').map((o) => o.totalIncVat));
const awaitingDispatch = () => orders.filter((o) => ['CONFIRMED', 'PROCESSING', 'READY_FOR_COLLECTION'].includes(o.status)).length;

/** Splits an amount by relative shares without losing a penny (the last share takes the rest). */
function splitMoney(amount, shares) {
  const pence = Math.round(Number(amount) * 100);
  const parts = shares.map((s) => Math.floor((pence * s) / sum(shares)));
  parts[parts.length - 1] += pence - sum(parts);
  return parts.map(fromPennies);
}

/** Sample series as points: { at, revenueIncVat, orders, customers (running total), newCustomers }. */
function samplePoints({ orders: placed, newCustomers, revenueShare }, revenue, step, end) {
  const money = splitMoney(revenue, revenueShare);
  let customers = mockStore.customers.length - sum(newCustomers);
  return placed.map((count, i) => {
    customers += newCustomers[i];
    return {
      at: new Date(end - (placed.length - 1 - i) * step).toISOString(),
      revenueIncVat: money[i],
      orders: count,
      customers,
      newCustomers: newCustomers[i],
    };
  });
}

const sampleDays = () => samplePoints(dashboardSeries.days, totalRevenue(), 24 * HOUR, MOCK_NOW);

/** Trade's share of revenue in percent per period (sample figures until the reporting API). */
const TRADE_SHARE = { today: 64, week: 73, month: 71 };

const mock = {
  /**
   * The trading overview for a period: its totals and the points to chart, oldest first
   * (hours for today, days otherwise). `customers` is the running total of accounts;
   * `tradePercent` and `retailPercent` split the revenue and add up to 100. The API's sales
   * report gives net sales by account type: work them out here, or send null to hide the bar.
   * @param {'today' | 'week' | 'month'} period
   */
  async trading(period) {
    await delay(350);
    const days = sampleDays();
    const points =
      period === 'today'
        ? samplePoints(dashboardSeries.hours, days.at(-1).revenueIncVat, HOUR, MOCK_NOW - (MOCK_NOW % HOUR))
        : days.slice(period === 'week' ? -7 : -30);
    const revenue = sumMoney(points.map((p) => p.revenueIncVat));
    const count = sum(points.map((p) => p.orders));
    return {
      unit: period === 'today' ? 'hour' : 'day',
      points,
      revenueIncVat: revenue,
      orders: count,
      averageOrderValueIncVat: count ? fromPennies(Math.round((Number(revenue) * 100) / count)) : null,
      newCustomers: sum(points.map((p) => p.newCustomers)),
      tradePercent: TRADE_SHARE[period],
      retailPercent: 100 - TRADE_SHARE[period],
    };
  },

  /**
   * The eight business-wide figures at the top of the dashboard.
   * Counts come from the sample data; money is totalled here, standing in for the
   * reporting API, and returned as decimal strings. Changes against the previous period,
   * quotations and baskets are fixed sample figures (no such modules yet).
   */
  async overview() {
    await delay(350);
    const { customers, tradeApplications, catalogue } = mockStore;
    const days = sampleDays();
    return {
      asOf: new Date(MOCK_NOW).toISOString(),
      revenueIncVat: totalRevenue(),
      customers: customers.length,
      customersTrend: days.filter((_, i) => i % 3 === 2).map((d) => d.customers),
      tradeAccounts: customers.filter((a) => a.accountType === 'TRADE').length,
      pendingTradeApplications: tradeApplications.filter((a) => a.status === 'PENDING').length,
      products: catalogue.products.length,
      productsPublished: catalogue.products.filter((p) => p.status === 'PUBLISHED').length,
      productsDraft: catalogue.products.filter((p) => p.status === 'DRAFT').length,
      ordersThisWeek: sum(days.slice(-7).map((d) => d.orders)),
      awaitingDispatch: awaitingDispatch(),
      quotations: 18,
      quotationsAwaitingReply: 4,
      activeBaskets: 12,
      basketValueIncVat: '4219.40',
      lowStock: products.filter((p) => p.stockOnHand <= p.lowStockThreshold).length,
      outOfStock: products.filter((p) => p.stockOnHand === 0).length,
    };
  },

  /** Counts for the work queues the dashboard links to. */
  async queues() {
    const approvals = await approvalsService.list();
    return {
      pendingTradeApplications: mockStore.tradeApplications.filter((a) => a.status === 'PENDING').length,
      pendingApprovals: approvals.length,
      ordersToDispatch: awaitingDispatch(),
      lowStockProducts: products.filter((p) => p.stockOnHand <= p.lowStockThreshold).length,
    };
  },
};

/**
 * Reporting read models: backend Phase 7 (§13). KPI formulas are NOT agreed with BBEW
 * yet (§16): no margin figures are shown on purpose.
 */
export const dashboardService = defineService({ module: 'Reporting', phase: 'Phase 7', mock });
