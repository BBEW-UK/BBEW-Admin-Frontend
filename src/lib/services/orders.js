import { ApiError, ApiNotAvailableError } from '@/lib/api/errors';
import { apiDownload, apiRequest, toQuery } from '@/lib/api/http';
import { IS_MOCK } from '@/lib/config';
import { createCollection } from '@/lib/mock/collection';
import { commerceProducts, creditNotes as mockCreditNotes, invoices as mockInvoices, orders as seed, parties, payments as mockPayments } from '@/lib/mock/commerce';
import { formatDayMonth } from '@/lib/format';
import { delay } from '@/lib/mock/delay';
import { addMoney, fromPennies, MOCK_NOW, mockId, mulMoney, pennies, sumMoney, vatOf } from '@/lib/mock/seed';

import { actorName, collectPages, countOf, staffNameLookup } from './live';
import { summaryOf } from './reports';
import { clone, defineService } from './service';

/**
 * Orders (BBEW-Backend docs/api/orders.md, ADR 0009). An order has separate statuses:
 * the order itself, fulfilment, payment and refund. The status tabs follow the API, not the Stitch designs (decision 19 Dec 2026).
 */
export const ORDER_STATUSES = ['PLACED', 'CONFIRMED', 'COMPLETED', 'CANCELLED'];
export const FULFILMENT_STATUSES = ['PENDING', 'PROCESSING', 'DELAYED', 'DISPATCHED', 'READY_FOR_COLLECTION', 'DELIVERED', 'COLLECTED', 'CANCELLED'];
export const FULFILMENT_METHODS = ['DELIVERY', 'COLLECTION'];
/** Payment statuses. INVOICED and OVERDUE are mock only: Trade orders on terms, which the API does not have. */
export const PAYMENT_STATUSES = ['AWAITING_PAYMENT', 'PAID', 'CANCELLED', ...(IS_MOCK ? ['INVOICED', 'OVERDUE'] : [])];
export const CUSTOMER_TYPES = ['REGULAR', 'TRADE', 'GUEST'];
export const CARRIERS = ['DPD UK', 'Royal Mail', 'DHL Parcel UK', 'UPS UK', 'Parcelforce'];
export const CANCEL_REASONS = ['Customer requested cancellation', 'Duplicate order', 'Stock shortage', 'Payment failed', 'Suspected fraud'];

/** Fulfilment steps staff may move to, by method and current step (backend domain/order.js). */
const FULFILMENT_NEXT = {
  DELIVERY: { PENDING: ['PROCESSING', 'DELAYED', 'DISPATCHED'], PROCESSING: ['DELAYED', 'DISPATCHED'], DELAYED: ['PROCESSING', 'DISPATCHED'], DISPATCHED: ['DELIVERED', 'DELAYED'] },
  COLLECTION: { PENDING: ['PROCESSING', 'DELAYED', 'READY_FOR_COLLECTION'], PROCESSING: ['DELAYED', 'READY_FOR_COLLECTION'], DELAYED: ['PROCESSING', 'READY_FOR_COLLECTION'], READY_FOR_COLLECTION: ['COLLECTED', 'DELAYED'] },
};
const GOODS_RELEASED = ['DISPATCHED', 'READY_FOR_COLLECTION', 'DELIVERED', 'COLLECTED'];

/**
 * What staff may do next, by the backend's rules. Live order details carry `actions`
 * from the API; list rows and mock orders work it out here. An order can be confirmed
 * only once it is paid (or, in the mock, sold on Trade terms).
 * @returns {{ canConfirm: boolean, canCancel: boolean, canSetTracking: boolean, nextFulfilmentSteps: string[] }}
 */
export function orderActions(order) {
  if (order.actions) return order.actions;
  return {
    canConfirm: order.status === 'PLACED' && ['PAID', 'INVOICED'].includes(order.paymentStatus),
    canCancel: ['PLACED', 'CONFIRMED'].includes(order.status) && !GOODS_RELEASED.includes(order.fulfilmentStatus),
    canSetTracking: order.deliveryMethod === 'DELIVERY' && ['DISPATCHED', 'DELIVERED'].includes(order.fulfilmentStatus),
    nextFulfilmentSteps: order.status === 'CONFIRMED' ? (FULFILMENT_NEXT[order.deliveryMethod]?.[order.fulfilmentStatus] ?? []) : [],
  };
}

/** Orders staff placed for a customer; the rest came from the customer (website or accepted quote). */
export const isAdminOrder = (order) => order.channel === 'MANUAL';

/**
 * Staff may change the lines of orders staff created, until the goods leave; an order the
 * customer placed is never edited for them (ADR 0017). Mock-only: the API has no edits yet.
 */
export const canEditLines = (order) => isAdminOrder(order) && ['PLACED', 'CONFIRMED'].includes(order.status) && !GOODS_RELEASED.includes(order.fulfilmentStatus);

const orders = createCollection(seed, {
  tabs: Object.fromEntries(ORDER_STATUSES.map((s) => [s, (o) => o.status === s])),
  search: (o) => [o.orderNumber, o.customer.name, o.customer.company, o.customer.code, o.customer.email, o.invoiceNumber, o.delivery.trackingNumber, o.poReference, ...o.lines.map((l) => l.sku)].filter(Boolean).join(' '),
});

const now = () => new Date(MOCK_NOW).toISOString();
let manualSeq = 10482;
const ACTOR = 'Eleanor Wright';
const withActions = (o) => ({ ...o, lineCount: o.lines.length, actions: orderActions({ ...o, actions: undefined }), documents: mockDocuments(o) });

/** The order's invoice, payment and credit notes, as the live detail gets from the payments API. */
function mockDocuments(o) {
  const invoice = mockInvoices.find((i) => i.orderId === o.id);
  return {
    invoice: invoice ? { id: invoice.id, number: invoice.number } : null,
    paymentId: mockPayments.find((p) => p.orderId === o.id && p.status === 'SUCCEEDED')?.id ?? null,
    creditNotes: mockCreditNotes.filter((c) => c.orderNumber === o.orderNumber && ['ISSUED', 'APPLIED'].includes(c.status)).map((c) => ({ id: c.id, number: c.number, totalIncVat: c.totalIncVat })),
    canRefund: o.paymentStatus === 'PAID' && o.refundStatus !== 'REFUNDED',
  };
}
const deliverySettings = { flatRateNet: '9.95', freeOverNet: '150.00', vatRate: 'STANDARD', updatedAt: '2026-12-01T09:00:00.000Z' };

function refuse(message) {
  return new ApiError({ code: 'ORDER_TRANSITION_NOT_ALLOWED', message, status: 409 });
}

/** Counts for the KPI row (design 39) from a set of orders. */
function summarise(all) {
  const count = (pred) => all.filter(pred).length;
  const value = sumMoney(all.filter((o) => o.status !== 'CANCELLED').map((o) => o.totalIncVat));
  const active = count((o) => o.status !== 'CANCELLED');
  return {
    total: all.length,
    placed: count((o) => o.status === 'PLACED'),
    confirmed: count((o) => o.status === 'CONFIRMED'),
    completed: count((o) => o.status === 'COMPLETED'),
    cancelled: count((o) => o.status === 'CANCELLED'),
    processing: count((o) => o.status === 'CONFIRMED' && o.fulfilmentStatus === 'PROCESSING'),
    dispatched: count((o) => ['DISPATCHED', 'READY_FOR_COLLECTION'].includes(o.fulfilmentStatus)),
    delayed: count((o) => o.fulfilmentStatus === 'DELAYED'),
    retail: count((o) => o.customer.type === 'REGULAR'),
    trade: count((o) => o.customer.type === 'TRADE'),
    guest: count((o) => o.customer.type === 'GUEST'),
    totalValueIncVat: value,
    averageOrderValueIncVat: active ? fromPennies(Math.round(pennies(value) / active)) : '0.00',
  };
}

/** Orders per day, oldest first (design 39 trend). */
function bucketByDay(list, days, nowMs) {
  const buckets = Array.from({ length: days }, () => 0);
  for (const o of list) {
    const age = Math.floor((nowMs - Date.parse(o.placedAt)) / 86_400_000);
    if (age >= 0 && age < days) buckets[days - 1 - age] += 1;
  }
  return buckets.map((value, i) => ({ label: formatDayMonth(new Date(nowMs - (days - 1 - i) * 86_400_000)), value }));
}

const mock = {
  /** @param {{ tab?: string, q?: string, filters?: Record<string, string> }} [query] */
  async list(query = {}) {
    return (await orders.list({ tab: query.tab ?? 'ALL', q: query.q, filters: query.filters })).map(withActions);
  },
  counts: (query) => orders.counts(query),
  get: async (id) => withActions(await orders.get(id)),

  /** @param {{ customerType?: string }} [scope] narrows to one customer type (guest orders, designs 53–59). */
  async summary({ customerType } = {}) {
    await delay(300);
    return summarise(orders.items.filter((o) => !customerType || o.customer.type === customerType));
  },

  async trend(days = 30, { customerType } = {}) {
    await delay(250);
    return bucketByDay(orders.items.filter((x) => !customerType || x.customer.type === customerType), days, MOCK_NOW);
  },

  /** Fulfilment figures (design 50). */
  async deliverySummary() {
    await delay(250);
    const all = orders.items;
    const count = (statuses) => all.filter((o) => o.status !== 'CANCELLED' && statuses.includes(o.fulfilmentStatus)).length;
    return {
      awaiting: all.filter((o) => o.status === 'CONFIRMED' && o.fulfilmentStatus === 'PENDING').length,
      processing: count(['PROCESSING']),
      delayed: count(['DELAYED']),
      dispatched: count(['DISPATCHED']),
      readyForCollection: count(['READY_FOR_COLLECTION']),
      delivered: count(['DELIVERED', 'COLLECTED']),
      trackingMissing: all.filter((o) => o.fulfilmentStatus === 'DISPATCHED' && !o.delivery.trackingNumber).length,
    };
  },

  /** Click & Collect figures: collection orders by counter step. */
  async collectionSummary() {
    await delay(250);
    const all = orders.items.filter((o) => o.deliveryMethod === 'COLLECTION' && ['CONFIRMED', 'COMPLETED'].includes(o.status));
    const count = (statuses) => all.filter((o) => statuses.includes(o.fulfilmentStatus)).length;
    return { toPrepare: count(['PENDING', 'PROCESSING']), delayed: count(['DELAYED']), ready: count(['READY_FOR_COLLECTION']), collected: count(['COLLECTED']) };
  },

  async confirm(id, note) {
    const current = await orders.get(id);
    if (!orderActions(current).canConfirm) throw refuse(current.status === 'PLACED' ? 'This order has not been paid yet.' : 'Only a placed order can be confirmed.');
    return withActions(
      await orders.update(id, (o) => ({ status: 'CONFIRMED', timeline: [...o.timeline, { label: 'Order confirmed', at: now(), by: ACTOR, note: note || undefined }] })),
    );
  },

  /**
   * Move fulfilment one step (designs 46 and 50). Delivered or collected
   * completes the order.
   */
  async fulfil(id, status, note, extra = {}) {
    const current = await orders.get(id);
    if (!orderActions(current).nextFulfilmentSteps.includes(status)) throw refuse(`This order cannot move to ${status.toLowerCase().replace(/_/g, ' ')} now.`);
    const done = status === 'DELIVERED' || status === 'COLLECTED';
    return withActions(
      await orders.update(id, (o) => ({
        fulfilmentStatus: status,
        status: done ? 'COMPLETED' : o.status,
        ...extra,
        timeline: [
          ...o.timeline,
          { label: `Fulfilment: ${status.toLowerCase().replace(/_/g, ' ')}`, at: now(), by: ACTOR, note: note || undefined },
          ...(done ? [{ label: 'Order completed', at: now(), by: 'System' }] : []),
        ],
      })),
    );
  },

  /** Dispatch with carrier details (designs 50 and 173). The API does not keep the parcel count. */
  async dispatch(id, { carrier, trackingNumber, parcels, note }) {
    const current = await orders.get(id);
    return mock.fulfil(id, 'DISPATCHED', note || `${carrier} · ${trackingNumber}`, {
      delivery: { ...current.delivery, carrier, trackingNumber, parcels: Number(parcels) || current.delivery.parcels },
    });
  },
  /** Adds or corrects the tracking of a dispatched delivery. */
  async setTracking(id, { carrier, trackingNumber }) {
    return withActions(await orders.update(id, (o) => ({ delivery: { ...o.delivery, carrier, trackingNumber } })));
  },

  async cancel(id, reason) {
    if (!reason?.trim()) throw new ApiError({ code: 'VALIDATION_ERROR', message: 'Give a reason for cancelling.', status: 400, details: [{ location: 'body', path: 'reason', message: 'Give a reason for cancelling.', code: 'too_small' }] });
    const current = await orders.get(id);
    if (!orderActions(current).canCancel) throw refuse('This order can no longer be cancelled.');
    return withActions(
      await orders.update(id, (o) => ({
        status: 'CANCELLED',
        fulfilmentStatus: 'CANCELLED',
        cancelReason: reason,
        // Cancelling never refunds a paid order: staff do that from Refunds.
        paymentStatus: o.paymentStatus === 'PAID' ? 'PAID' : 'CANCELLED',
        timeline: [...o.timeline, { label: 'Order cancelled', at: now(), by: ACTOR, note: reason }],
      })),
    );
  },

  async addNote(id, text) {
    return withActions(await orders.update(id, (o) => ({ notes: [{ id: mockId('0104', o.notes.length + 500), author: ACTOR, at: now(), text }, ...o.notes] })));
  },

  /**
   * Change quantities (design 48). `lines` is [{ productId, quantity }]. Totals are
   * recalculated here, standing in for the backend.
   */
  async editLines(id, lines, reason) {
    if (!canEditLines(await orders.get(id))) throw refuse('Only an order created by staff can be edited, until it is dispatched.');
    return withActions(
      await orders.update(id, (o) => {
        const next = o.lines
          .map((l) => {
            const change = lines.find((c) => c.productId === l.productId);
            const quantity = change ? Number(change.quantity) : l.quantity;
            return { ...l, quantity, discountExVat: '0.00', lineTotalExVat: mulMoney(l.unitPriceExVat, quantity) };
          })
          .filter((l) => l.quantity > 0);
        const totals = totalsFor(next, o.deliveryExVat);
        return {
          lines: next,
          items: next.map((l) => ({ sku: l.sku, name: l.name, imageUrl: l.imageUrl, sellingUnit: l.unit, quantity: l.quantity, unitPriceExVat: l.unitPriceExVat, lineTotalExVat: l.lineTotalExVat })),
          ...totals,
          outstanding: fromPennies(Math.max(0, pennies(totals.totalIncVat) - pennies(o.amountPaid))),
          timeline: [...o.timeline, { label: 'Order edited', at: now(), by: ACTOR, note: reason }],
        };
      }),
    );
  },

  /** Price a draft for the create-order wizard (design 47). */
  async quote({ customerType, lines, deliveryExVat = '0.00', discountPercent = 0 }) {
    await delay(150);
    const priced = lines.map((l) => {
      const product = commerceProducts.find((p) => p.id === l.productId);
      const unit = customerType === 'TRADE' ? product.tradePriceExVat : product.priceExVat;
      const gross = mulMoney(unit, l.quantity);
      const discountExVat = fromPennies(Math.round((pennies(gross) * discountPercent) / 100));
      return { ...product, productId: product.id, regularUnitExVat: product.priceExVat, unitPriceExVat: unit, quantity: l.quantity, discountExVat, lineTotalExVat: fromPennies(pennies(gross) - pennies(discountExVat)) };
    });
    return { lines: priced, ...totalsFor(priced, deliveryExVat) };
  },

  async create({ customerId, lines, deliveryMethod, carrier, deliveryExVat, paymentMethod, discountPercent, poReference, note }) {
    const party = parties.find((p) => p.id === customerId);
    const draft = await mock.quote({ customerType: party.type, lines, deliveryExVat, discountPercent });
    manualSeq += 1;
    const number = manualSeq;
    const order = {
      id: mockId('0103', 9000 + number),
      orderNumber: `BBEW-${number}`,
      channel: 'MANUAL',
      quotationNumber: null,
      customer: { id: party.id, code: party.code, type: party.type, name: party.name, company: party.company, email: party.email, phone: party.phone, accountType: party.type === 'TRADE' ? 'TRADE' : 'RETAIL' },
      placedAt: now(),
      status: 'PLACED',
      fulfilmentStatus: 'PENDING',
      paymentStatus: paymentMethod === 'TRADE_INVOICE' ? 'INVOICED' : 'AWAITING_PAYMENT',
      refundStatus: 'NONE',
      paymentMethod,
      deliveryMethod,
      delivery: { carrier: deliveryMethod === 'DELIVERY' ? carrier : null, service: deliveryMethod === 'DELIVERY' ? 'Standard' : 'Trade counter collection', trackingNumber: null, parcels: 1, estimatedAt: null, address: { name: party.company ?? party.name, ...party.address } },
      poReference: poReference || null,
      lines: draft.lines.map(({ productId, sku, name, imageUrl, brand, unit, quantity, regularUnitExVat, unitPriceExVat, discountExVat, lineTotalExVat }) => ({ productId, sku, name, imageUrl, brand, unit, quantity, regularUnitExVat, unitPriceExVat, discountExVat, lineTotalExVat })),
      items: draft.lines.map((l) => ({ sku: l.sku, name: l.name, imageUrl: l.imageUrl, sellingUnit: l.unit, quantity: l.quantity, unitPriceExVat: l.unitPriceExVat, lineTotalExVat: l.lineTotalExVat })),
      subtotalExVat: draft.subtotalExVat,
      discountExVat: draft.discountExVat,
      deliveryExVat: draft.deliveryExVat,
      netExVat: draft.netExVat,
      vatAmount: draft.vatAmount,
      totalIncVat: draft.totalIncVat,
      amountPaid: '0.00',
      outstanding: draft.totalIncVat,
      invoiceNumber: null,
      timeline: [{ label: 'Order created by staff', at: now(), by: ACTOR }],
      notes: note ? [{ id: mockId('0104', 9999), author: ACTOR, at: now(), text: note }] : [],
    };
    return withActions(await orders.create(order));
  },

  /** Customers and guests to choose from in the create-order wizard. */
  async parties(type) {
    await delay(150);
    return clone(parties.filter((p) => p.type === type));
  },

  async products(q = '') {
    await delay(150);
    const needle = q.trim().toLowerCase();
    return clone(commerceProducts.filter((p) => !needle || `${p.name} ${p.sku} ${p.brand}`.toLowerCase().includes(needle)));
  },

  /** The delivery charge (orders_settings:EDIT). One flat rate, free over a basket value. */
  async deliverySettings() {
    await delay(200);
    return clone(deliverySettings);
  },
  async saveDeliverySettings({ flatRateNet, freeOverNet }) {
    await delay(300);
    Object.assign(deliverySettings, { flatRateNet, freeOverNet: freeOverNet || null, updatedAt: now() });
    return clone(deliverySettings);
  },
};

function totalsFor(lines, deliveryExVat = '0.00') {
  const subtotalExVat = sumMoney(lines.map((l) => mulMoney(l.unitPriceExVat, l.quantity)));
  const discountExVat = sumMoney(lines.map((l) => l.discountExVat ?? '0.00'));
  const netExVat = fromPennies(pennies(subtotalExVat) - pennies(discountExVat));
  const taxable = addMoney(netExVat, deliveryExVat);
  const vatAmount = vatOf(taxable);
  return { subtotalExVat, discountExVat, deliveryExVat, netExVat, vatAmount, totalIncVat: addMoney(taxable, vatAmount) };
}

// ------------------------------------------------------------------------------- Live

const notYet = (module, phase = 'Phase 5 follow-up') => async () => {
  throw new ApiNotAvailableError({ module, phase });
};
const guestsNotYet = () => new ApiNotAvailableError({ module: 'Guest checkout', phase: 'Phase 5 follow-up' });

const customerType = (accountType) => (accountType === 'TRADE' ? 'TRADE' : 'REGULAR');

/** An order list row from the API, in the screens' shape. Lines arrive only on the detail. */
function fromSummary(o) {
  return {
    id: o.id,
    orderNumber: o.reference,
    placedAt: o.placedAt,
    customer: { id: o.accountId, name: o.accountName, company: null, code: null, type: customerType(o.accountType), accountType: o.accountType },
    status: o.status,
    fulfilmentStatus: o.fulfilmentStatus,
    paymentStatus: o.paymentStatus,
    paymentMethod: null,
    deliveryMethod: o.fulfilmentMethod,
    delivery: { carrier: o.carrier ?? null, service: null, trackingNumber: o.trackingNumber ?? null, parcels: null, estimatedAt: null, address: null },
    poReference: o.poReference,
    lines: null,
    lineCount: o.lineCount,
    totalIncVat: o.totalGross,
    invoiceNumber: null,
  };
}

const DIMENSION_LABELS = { FULFILMENT: 'Fulfilment', PAYMENT: 'Payment', REFUND: 'Refund' };
const HISTORY_LABELS = { PLACED: 'Order placed', CONFIRMED: 'Order confirmed', COMPLETED: 'Order completed', CANCELLED: 'Order cancelled' };

function addressOf(a) {
  if (!a) return null;
  return { name: a.companyName || a.contactName, contact: a.contactName, line1: a.line1, line2: a.line2, town: a.townCity, county: a.county, postcode: a.postcode, phone: a.phone };
}

const PROVIDER_METHOD = { STRIPE: 'STRIPE', PAYPAL: 'PAYPAL', FAKE: 'TEST_PAYMENT' };

/** An order's payment figures and documents, from GET /admin/payments/orders/:id. */
function paymentDetails(money) {
  if (!money) return { paymentMethod: null, invoiceNumber: null, amountPaid: null, outstanding: null, documents: { invoice: null, paymentId: null, creditNotes: [], canRefund: false, unavailable: true } };
  const paid = money.payments.find((p) => p.status === 'SUCCEEDED');
  return {
    paymentMethod: paid ? PROVIDER_METHOD[paid.provider] : null,
    invoiceNumber: money.invoice?.reference ?? null,
    amountPaid: paid?.amount ?? '0.00',
    // An order is paid in full or not at all.
    outstanding: money.paymentStatus === 'AWAITING_PAYMENT' ? money.totalGross : '0.00',
    documents: {
      invoice: money.invoice ? { id: money.invoice.id, number: money.invoice.reference } : null,
      paymentId: paid?.id ?? null,
      creditNotes: money.creditNotes.map((c) => ({ id: c.id, number: c.reference, totalIncVat: c.totalGross })),
      canRefund: Boolean(money.refundable) && Number(money.refundable.remainingAmount) > 0,
    },
  };
}

/** An order detail from the API, in the screens' shape. */
function fromDetail(o, names, money) {
  const delivery = addressOf(o.deliveryAddress) ?? addressOf(o.billingAddress);
  const history = [...(o.history ?? [])].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  return {
    ...fromSummary({ ...o, totalGross: o.totals.totalGross, lineCount: o.items.length }),
    channel: o.quote ? 'QUOTATION' : 'WEBSITE',
    quotationNumber: o.quote?.reference ?? null,
    quotationId: o.quote?.id ?? null,
    customer: {
      id: o.accountId,
      name: o.accountName,
      company: o.billingAddress?.companyName ?? null,
      code: null,
      type: customerType(o.accountType),
      accountType: o.accountType,
      email: null,
      phone: o.billingAddress?.phone ?? o.deliveryAddress?.phone ?? null,
    },
    refundStatus: o.refundStatus,
    customerNote: o.customerNote,
    couponCode: o.couponCode,
    cancelReason: o.cancelReason,
    delivery: {
      carrier: o.carrier ?? null,
      service: o.fulfilmentMethod === 'COLLECTION' ? 'Collection' : 'Delivery',
      trackingNumber: o.trackingNumber ?? null,
      parcels: null,
      estimatedAt: null,
      collectionPoint: o.collectionPoint,
      address: delivery,
    },
    billingAddress: addressOf(o.billingAddress),
    lines: o.items.map((i) => ({
      lineNumber: i.lineNumber,
      productId: i.productId,
      sku: i.sku,
      name: i.name,
      brand: i.brandName,
      unit: i.sellingUnit,
      quantity: i.quantity,
      regularUnitExVat: i.listUnitPrice,
      unitPriceExVat: i.unitPrice,
      discountExVat: i.lineDiscount,
      basketDiscountExVat: i.basketDiscount,
      lineTotalExVat: i.lineNet,
      vatPercent: i.vatPercent,
      promotionLabel: i.promotionLabel,
      priceSource: i.priceSource,
    })),
    subtotalExVat: o.totals.subtotalNet,
    discountExVat: o.totals.discountTotal,
    deliveryExVat: o.totals.deliveryNet,
    netExVat: o.totals.totalNet,
    vatAmount: o.totals.totalVat,
    totalIncVat: o.totals.totalGross,
    vatBreakdown: o.totals.vatBreakdown,
    paymentDueAt: o.paymentDueAt,
    ...paymentDetails(money),
    timeline: history.map((h) => ({
      label: h.dimension === 'ORDER' ? (HISTORY_LABELS[h.toStatus] ?? `Order ${h.toStatus.toLowerCase()}`) : `${DIMENSION_LABELS[h.dimension] ?? 'Status'}: ${h.toStatus.toLowerCase().replace(/_/g, ' ')}`,
      at: h.createdAt,
      by: actorName(names, h, o.accountName),
      note: h.note ?? undefined,
    })),
    notes: (o.notes ?? []).map((n) => ({ id: n.id, author: names.get(n.authorId) ?? 'Staff member', at: n.createdAt, text: n.body })),
    actions: o.actions,
  };
}

/** Payment details need payments:VIEW; without it the order still opens, showing "—". */
const detail = async (promise) => {
  const order = await promise;
  const [names, money] = await Promise.all([staffNameLookup(), apiRequest(`/admin/payments/orders/${order.id}`).catch(() => null)]);
  return fromDetail(order, names, money);
};

/** API query from the list screen's tab, search and filters. */
function liveQuery({ tab, q, filters = {} } = {}) {
  if (filters['customer.type'] === 'GUEST') throw guestsNotYet();
  return { status: tab, search: q?.trim() || undefined, fulfilmentStatus: filters.fulfilmentStatus, method: filters.deliveryMethod };
}

/** Filters the API does not take: applied to the loaded rows. */
const clientFilter = (filters = {}) => (o) =>
  (!filters['customer.type'] || filters['customer.type'] === 'ALL' || o.customer.type === filters['customer.type']) &&
  (!filters.paymentStatus || filters.paymentStatus === 'ALL' || o.paymentStatus === filters.paymentStatus);

const live = {
  async list(query = {}) {
    const rows = await collectPages('/admin/orders', liveQuery(query));
    return rows.map(fromSummary).filter(clientFilter(query.filters));
  },
  async counts({ q, filters = {} } = {}) {
    const params = liveQuery({ q, filters });
    if ((filters['customer.type'] && filters['customer.type'] !== 'ALL') || (filters.paymentStatus && filters.paymentStatus !== 'ALL')) {
      const rows = (await live.list({ q, filters })).filter(clientFilter(filters));
      return Object.fromEntries([['ALL', rows.length], ...ORDER_STATUSES.map((s) => [s, rows.filter((o) => o.status === s).length])]);
    }
    const totals = await Promise.all([undefined, ...ORDER_STATUSES].map((status) => countOf('/admin/orders', { ...params, status })));
    return Object.fromEntries([['ALL', totals[0]], ...ORDER_STATUSES.map((s, i) => [s, totals[i + 1]])]);
  },
  get: (id) => detail(apiRequest(`/admin/orders/${id}`)),

  /** The split by type and the values cover every order, so they are left out for one customer type. */
  async summary({ customerType: type } = {}) {
    if (type === 'GUEST') throw guestsNotYet();
    const count = (params) => countOf('/admin/orders', params);
    const [all, total, placed, confirmed, completed, cancelled, processing, dispatched, ready, delayed] = await Promise.all([
      !type || type === 'ALL' ? summaryOf('orders') : null,
      count({}),
      count({ status: 'PLACED' }),
      count({ status: 'CONFIRMED' }),
      count({ status: 'COMPLETED' }),
      count({ status: 'CANCELLED' }),
      count({ status: 'CONFIRMED', fulfilmentStatus: 'PROCESSING' }),
      count({ fulfilmentStatus: 'DISPATCHED' }),
      count({ fulfilmentStatus: 'READY_FOR_COLLECTION' }),
      count({ fulfilmentStatus: 'DELAYED' }),
    ]);
    return { total, placed, confirmed, completed, cancelled, processing, dispatched: dispatched + ready, delayed, retail: all?.retail ?? null, trade: all?.trade ?? null, guest: null, totalValueIncVat: all?.totalValueIncVat ?? null, averageOrderValueIncVat: all?.averageOrderValueIncVat ?? null };
  },
  async trend(days = 30, { customerType: type } = {}) {
    if (type === 'GUEST') throw guestsNotYet();
    const to = new Date();
    const from = new Date(to.getTime() - days * 86_400_000);
    const rows = await collectPages('/admin/orders', { from: from.toISOString(), to: to.toISOString() });
    return bucketByDay(rows, days, to.getTime());
  },
  /** One row per order, with every total (the list rows have only the gross). */
  exportCsv: (period) => apiDownload(`/admin/orders/export${toQuery(period)}`),
  async deliverySummary() {
    const count = (params) => countOf('/admin/orders', params);
    const [all, awaiting, processing, delayed, dispatched, readyForCollection, delivered, collected] = await Promise.all([
      summaryOf('orders'),
      count({ status: 'CONFIRMED', fulfilmentStatus: 'PENDING' }),
      count({ status: 'CONFIRMED', fulfilmentStatus: 'PROCESSING' }),
      count({ fulfilmentStatus: 'DELAYED' }),
      count({ fulfilmentStatus: 'DISPATCHED' }),
      count({ fulfilmentStatus: 'READY_FOR_COLLECTION' }),
      count({ fulfilmentStatus: 'DELIVERED' }),
      count({ fulfilmentStatus: 'COLLECTED' }),
    ]);
    return { awaiting, processing, delayed, dispatched, readyForCollection, delivered: delivered + collected, trackingMissing: all?.trackingMissing ?? null };
  },
  async collectionSummary() {
    const count = (params) => countOf('/admin/orders', { method: 'COLLECTION', ...params });
    const [pending, processing, delayed, ready, collected] = await Promise.all([
      count({ status: 'CONFIRMED', fulfilmentStatus: 'PENDING' }),
      count({ status: 'CONFIRMED', fulfilmentStatus: 'PROCESSING' }),
      count({ fulfilmentStatus: 'DELAYED' }),
      count({ fulfilmentStatus: 'READY_FOR_COLLECTION' }),
      count({ fulfilmentStatus: 'COLLECTED' }),
    ]);
    return { toPrepare: pending + processing, delayed, ready, collected };
  },

  confirm: (id, note) => detail(apiRequest(`/admin/orders/${id}/confirm`, { method: 'POST', body: note ? { note } : {} })),
  fulfil: (id, status, note, extra = {}) => detail(apiRequest(`/admin/orders/${id}/fulfilment`, { method: 'POST', body: { status, ...(note ? { note } : {}), ...extra } })),
  dispatch: (id, { carrier, trackingNumber, note }) =>
    live.fulfil(id, 'DISPATCHED', note, { carrier: carrier || null, trackingNumber: trackingNumber || null }),
  setTracking: (id, { carrier, trackingNumber }) =>
    detail(apiRequest(`/admin/orders/${id}/tracking`, { method: 'PUT', body: { carrier: carrier || null, trackingNumber: trackingNumber || null } })),
  cancel: (id, reason) => detail(apiRequest(`/admin/orders/${id}/cancel`, { method: 'POST', body: { reason } })),
  addNote: (id, text) => detail(apiRequest(`/admin/orders/${id}/notes`, { method: 'POST', body: { body: text } })),

  editLines: notYet('Order editing'),
  quote: notYet('Staff order creation'),
  create: notYet('Staff order creation'),
  parties: notYet('Staff order creation'),
  products: notYet('Staff order creation'),

  deliverySettings: () => apiRequest('/admin/orders/delivery-settings'),
  saveDeliverySettings: ({ flatRateNet, freeOverNet }) =>
    apiRequest('/admin/orders/delivery-settings', { method: 'PUT', body: { flatRateNet, freeOverNet: freeOverNet || null } }),
};

/** Orders module: backend Phase 5, live (docs/api/orders.md). */
export const ordersService = defineService({ module: 'Orders', phase: 'Phase 5', mock, live });
