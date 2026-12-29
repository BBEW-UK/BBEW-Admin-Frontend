import { ApiNotAvailableError } from '@/lib/api/errors';
import { createCollection } from '@/lib/mock/collection';
import { baskets as seed } from '@/lib/mock/commerce';
import { delay } from '@/lib/mock/delay';
import { addMoney, MOCK_NOW, mulMoney, sumMoney, vatOf } from '@/lib/mock/seed';

import { collectPages } from './live';
import { summaryOf } from './reports';
import { defineService } from './service';

/** Basket states (designs 102–107, 60). A basket is not an order. */
export const BASKET_STATUSES = ['ACTIVE', 'ABANDONED', 'CONVERTED', 'EXPIRED'];

const baskets = createCollection(seed, {
  tabs: {
    ...Object.fromEntries(BASKET_STATUSES.map((s) => [s, (b) => b.status === s])),
    REGULAR: (b) => b.customer.type === 'REGULAR',
    TRADE: (b) => b.customer.type === 'TRADE',
    GUEST: (b) => b.customer.type === 'GUEST',
  },
  search: (b) => [b.reference, b.customer.name, b.customer.company, b.customer.email, b.customer.code, ...b.lines.map((l) => `${l.sku} ${l.name}`)].filter(Boolean).join(' '),
});
const now = () => new Date(MOCK_NOW).toISOString();

const mock = {
  list: (query) => baskets.list(query),
  counts: (query) => baskets.counts(query),
  get: (id) => baskets.get(id),
  async summary({ customerType } = {}) {
    await delay(220);
    const all = baskets.items.filter((b) => !customerType || b.customer.type === customerType);
    const by = (s) => all.filter((b) => b.status === s);
    return {
      total: all.length,
      active: by('ACTIVE').length,
      abandoned: by('ABANDONED').length,
      converted: by('CONVERTED').length,
      expired: by('EXPIRED').length,
      regular: all.filter((b) => b.customer.type === 'REGULAR').length,
      trade: all.filter((b) => b.customer.type === 'TRADE').length,
      guest: all.filter((b) => b.customer.type === 'GUEST').length,
      activeValue: sumMoney(by('ACTIVE').map((b) => b.totalIncVat)),
      abandonedValue: sumMoney(by('ABANDONED').map((b) => b.totalIncVat)),
      recoveredValue: sumMoney(by('CONVERTED').map((b) => b.totalIncVat)),
      identifiable: all.filter((b) => b.customer.email).length,
    };
  },
  /** Send the "you left something in your basket" email (needs marketing consent for guests). */
  async sendRecovery(id) {
    return baskets.update(id, { recoveryEmailSentAt: now() });
  },
  async updateLines(id, lines, reason) {
    return baskets.update(id, (b) => {
      const next = b.lines
        .map((l) => ({ ...l, quantity: lines.find((x) => x.productId === l.productId)?.quantity ?? l.quantity }))
        .filter((l) => l.quantity > 0)
        .map((l) => ({ ...l, lineTotalExVat: mulMoney(l.unitPriceExVat, l.quantity) }));
      const subtotalExVat = sumMoney(next.map((l) => l.lineTotalExVat));
      const vatAmount = vatOf(subtotalExVat);
      return { lines: next, itemCount: next.reduce((n, l) => n + l.quantity, 0), subtotalExVat, discountExVat: '0.00', netExVat: subtotalExVat, vatAmount, totalIncVat: addMoney(subtotalExVat, vatAmount), lastActivityAt: now(), editReason: reason };
    });
  },
  async expire(id) {
    return baskets.update(id, { status: 'EXPIRED' });
  },
};

// ------------------------------------------------------------------------------- Live

/** Hours without activity before a basket counts as abandoned (the API's default). */
export const ABANDONED_AFTER_HOURS = 24;

const notYet = (module) => async () => {
  throw new ApiNotAvailableError({ module, phase: 'Phase 5 follow-up' });
};

/**
 * A row of GET /admin/carts/abandoned, in the screens' shape. The report has no lines or
 * values (backend-review: basket values), so those stay empty.
 */
function fromAbandoned(c) {
  const person = c.customer ? [c.customer.firstName, c.customer.lastName].filter(Boolean).join(' ') : '';
  return {
    id: c.cartId,
    reference: `Basket ${c.cartId.slice(0, 8).toUpperCase()}`,
    customer: {
      id: c.account?.id ?? null,
      name: person || c.customer?.email || c.account?.name || 'Customer',
      company: c.account?.accountType === 'TRADE' ? c.account.name : null,
      code: null,
      email: c.customer?.email ?? null,
      type: c.account?.accountType === 'TRADE' ? 'TRADE' : 'REGULAR',
      accountType: c.account?.accountType ?? null,
    },
    status: 'ABANDONED',
    lines: null,
    lineCount: c.itemCount,
    itemCount: c.quantity,
    couponCode: c.couponCode,
    totalIncVat: null,
    lastActivityAt: c.lastActivityAt,
    createdAt: null,
    recoveryEmailSentAt: null,
  };
}

const tabFilter = (tab) => (b) => !tab || tab === 'ALL' || b.status === tab || b.customer.type === tab;
const typeFilter = (type) => (b) => !type || type === 'ALL' || b.customer.type === type;
const searchFilter = (q) => {
  const needle = q?.trim().toLowerCase();
  return (b) => !needle || [b.reference, b.customer.name, b.customer.company, b.customer.email].filter(Boolean).join(' ').toLowerCase().includes(needle);
};

/** Live: the API reports abandoned baskets only (carts:VIEW). Guest baskets do not exist there. */
const live = {
  async list({ tab, q, filters = {} } = {}) {
    if (filters['customer.type'] === 'GUEST') throw new ApiNotAvailableError({ module: 'Guest checkout', phase: 'Phase 5 follow-up' });
    const rows = (await collectPages('/admin/carts/abandoned', { inactiveHours: ABANDONED_AFTER_HOURS }, { pageSize: 200 })).map(fromAbandoned);
    return rows.filter(tabFilter(tab)).filter(typeFilter(filters['customer.type'])).filter(searchFilter(q));
  },
  async counts({ q, filters = {} } = {}) {
    const rows = await live.list({ q, filters });
    return { ALL: rows.length, ACTIVE: 0, ABANDONED: rows.length, CONVERTED: 0, EXPIRED: 0, REGULAR: rows.filter(typeFilter('REGULAR')).length, TRADE: rows.filter(typeFilter('TRADE')).length };
  },
  /**
   * Totals and values cover every basket: the API does not split them by customer type.
   * Recovered = ordered within seven days of a basket reminder.
   */
  async summary({ customerType } = {}) {
    const allTypes = !customerType || customerType === 'ALL';
    const [rows, totals] = await Promise.all([live.list({ filters: { 'customer.type': customerType } }), allTypes ? summaryOf('baskets') : null]);
    return {
      total: totals?.total ?? null,
      active: totals?.active ?? null,
      abandoned: rows.length,
      converted: totals?.recovered ?? null,
      expired: null,
      regular: rows.filter(typeFilter('REGULAR')).length,
      trade: rows.filter(typeFilter('TRADE')).length,
      guest: null,
      activeValue: totals?.activeValue ?? null,
      abandonedValue: totals?.abandonedValue ?? null,
      recoveredValue: totals?.recoveredValue ?? null,
      identifiable: rows.filter((b) => b.customer.email).length,
    };
  },
  get: notYet('Basket detail'),
  sendRecovery: notYet('Basket recovery emails'),
  updateLines: notYet('Basket editing'),
  expire: notYet('Basket expiry'),
};

/** Baskets: the abandoned-basket report is live (docs/api/cart.md); the rest is mock until the backend adds it. */
export const basketsService = defineService({ module: 'Baskets', phase: 'Phase 5', mock, live });
