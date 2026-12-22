import { createCollection } from '@/lib/mock/collection';
import { baskets, guests as seed, orders, payments } from '@/lib/mock/commerce';
import { delay } from '@/lib/mock/delay';
import { fromPennies, MOCK_NOW, pennies, sumMoney } from '@/lib/mock/seed';

import { defineService } from './service';

/** Guest record states (designs 51, 52, 62). A guest is never merged on name alone. */
export const GUEST_STATUSES = ['ACTIVE', 'CONVERTED', 'BLOCKED'];
const ACTOR = 'Eleanor Wright';

const ordersOf = (g) => orders.filter((o) => o.customer.id === g.id);
const enrich = (g) => {
  const own = ordersOf(g);
  const collected = sumMoney(own.filter((o) => ['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(o.paymentStatus)).map((o) => o.totalIncVat));
  const refunded = sumMoney(payments.filter((p) => p.customer.id === g.id).map((p) => p.refundedAmount));
  const dates = own.map((o) => o.placedAt).sort();
  return {
    ...g,
    orderCount: own.length,
    activeOrders: own.filter((o) => ['PLACED', 'CONFIRMED'].includes(o.status)).length,
    delivered: own.filter((o) => o.status === 'COMPLETED').length,
    cancelled: own.filter((o) => o.status === 'CANCELLED').length,
    returned: own.filter((o) => o.returned).length,
    collected,
    refunded,
    netSpending: fromPennies(pennies(collected) - pennies(refunded)),
    firstPurchaseAt: dates[0] ?? null,
    lastPurchaseAt: dates.at(-1) ?? null,
    repeat: own.length > 1,
  };
};

const guests = createCollection(seed.map(enrich), {
  tabs: {
    NEW: (g) => g.orderCount <= 1,
    REPEAT: (g) => g.repeat,
    ...Object.fromEntries(GUEST_STATUSES.map((s) => [s, (g) => g.status === s])),
  },
  search: (g) => [g.code, g.name, g.email, g.phone, g.company, g.address.postcode].filter(Boolean).join(' '),
});
const now = () => new Date(MOCK_NOW).toISOString();

const mock = {
  list: (query) => guests.list(query),
  counts: (query) => guests.counts(query),
  async get(id) {
    const g = await guests.get(id);
    return {
      ...g,
      orders: structuredClone(ordersOf(g)),
      baskets: structuredClone(baskets.filter((b) => b.customer.id === g.id)),
      payments: structuredClone(payments.filter((p) => p.customer.id === g.id)),
    };
  },
  async summary() {
    await delay(240);
    const all = guests.items;
    const guestOrders = orders.filter((o) => o.customer.type === 'GUEST');
    const count = (s) => guestOrders.filter((o) => o.status === s).length;
    return {
      total: all.length,
      fresh: all.filter((g) => g.orderCount <= 1).length,
      repeat: all.filter((g) => g.repeat).length,
      orders: guestOrders.length,
      placed: count('PLACED'),
      confirmed: count('CONFIRMED'),
      dispatched: guestOrders.filter((o) => ['DISPATCHED', 'READY_FOR_COLLECTION'].includes(o.fulfilmentStatus)).length,
      completed: count('COMPLETED'),
      cancelled: count('CANCELLED'),
      returned: guestOrders.filter((o) => o.returned).length,
      baskets: baskets.filter((b) => b.customer.type === 'GUEST').length,
      netCollected: sumMoney(all.map((g) => g.netSpending)),
      collected: sumMoney(all.map((g) => g.collected)),
      refunded: sumMoney(all.map((g) => g.refunded)),
    };
  },
  /** Contact changes only: past orders and issued invoices keep their snapshot (design 62). */
  async update(id, { firstName, lastName, email, phone, address, reason }) {
    return guests.update(id, (g) => ({
      firstName, lastName, name: `${firstName} ${lastName}`, email, phone,
      address: { ...g.address, ...address },
      notes: [...(g.notes ?? []), { at: now(), by: ACTOR, text: `Contact details updated: ${reason}` }],
      updatedAt: now(), updatedBy: ACTOR,
    }));
  },
  async block(id, reason) {
    return guests.update(id, { status: 'BLOCKED', blockReason: reason });
  },
  async unblock(id) {
    return guests.update(id, { status: 'ACTIVE', blockReason: null });
  },
};

export const guestsService = defineService({ module: 'Guests', phase: 'Phase 5', mock });
