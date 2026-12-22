import { delay } from '@/lib/mock/delay';
import { dashboardByPeriod, orders, ordersTrend, products } from '@/lib/mock/data';
import { mockStore } from '@/lib/mock/store';

import { approvalsService } from './approvals';
import { clone, defineService } from './service';

const mock = {
  /** @param {'today' | 'week' | 'month'} period */
  async summary(period) {
    await delay(350);
    return clone(dashboardByPeriod[period]);
  },

  /**
   * The eight business-wide figures at the top of the dashboard (Stitch design 16).
   * Counts come from the sample data; money is totalled here, standing in for the
   * reporting API, and returned as decimal strings. Changes against the previous period,
   * quotations and baskets are fixed sample figures (no such modules yet).
   */
  async overview() {
    await delay(350);
    const { customers, tradeApplications, catalogue } = mockStore;
    const revenuePennies = orders
      .filter((o) => o.status !== 'CANCELLED')
      .reduce((sum, o) => sum + Math.round(Number(o.totalIncVat) * 100), 0);
    return {
      revenueIncVat: (revenuePennies / 100).toFixed(2),
      revenueChangePercent: 12.8,
      customers: customers.length,
      customersChangePercent: 8.4,
      tradeAccounts: customers.filter((a) => a.accountType === 'TRADE').length,
      pendingTradeApplications: tradeApplications.filter((a) => a.status === 'PENDING').length,
      products: catalogue.products.length,
      productsPublished: catalogue.products.filter((p) => p.status === 'PUBLISHED').length,
      productsDraft: catalogue.products.filter((p) => p.status === 'DRAFT').length,
      productCapacity: 10000,
      orders: orders.length,
      ordersChangePercent: 11.3,
      awaitingDispatch: orders.filter((o) => ['CONFIRMED', 'PROCESSING', 'READY_FOR_COLLECTION'].includes(o.status)).length,
      quotations: 18,
      quotationsAwaitingReply: 4,
      quotationWinRatePercent: 64.2,
      activeBaskets: 12,
      basketsRetail: 8,
      basketsTrade: 4,
      basketValueIncVat: '4219.40',
      lowStock: products.filter((p) => p.stockOnHand <= p.lowStockThreshold).length,
      outOfStock: products.filter((p) => p.stockOnHand === 0).length,
    };
  },

  async ordersTrend() {
    await delay(300);
    return clone(ordersTrend);
  },

  /** Counts for the work queues the dashboard links to. */
  async queues() {
    const approvals = await approvalsService.list();
    return {
      pendingTradeApplications: mockStore.tradeApplications.filter((a) => a.status === 'PENDING').length,
      pendingApprovals: approvals.length,
      lowStockProducts: products.filter((p) => p.stockOnHand <= p.lowStockThreshold).length,
    };
  },
};

/**
 * Reporting read models: backend Phase 7 (§13). KPI formulas are NOT agreed with BBEW
 * yet (§16): no margin figures are shown on purpose.
 */
export const dashboardService = defineService({ module: 'Reporting', phase: 'Phase 7', mock });
