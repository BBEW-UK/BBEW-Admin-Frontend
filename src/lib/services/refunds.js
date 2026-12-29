import { ApiError, ApiNotAvailableError } from '@/lib/api/errors';
import { apiRequest, toQuery } from '@/lib/api/http';
import { IS_MOCK } from '@/lib/config';
import { createCollection } from '@/lib/mock/collection';
import { refunds as seed } from '@/lib/mock/commerce';
import { delay } from '@/lib/mock/delay';
import { addMoney, fromPennies, MOCK_NOW, mockId, pennies, ref, sumMoney } from '@/lib/mock/seed';

import { collectPages, countOf, orderLookup, staffNameLookup } from './live';
import { ordersService } from './orders';
import { soleAmount } from './payments';
import { defineService } from './service';

/**
 * Refunds (BBEW-Backend docs/api/payments.md, ADR 0010; designs 120–124, 165, 166). Staff
 * refund whole units of order lines and/or the delivery charge; the server works out the
 * money, sends it to the provider at once and issues the credit note. Refunds never
 * restock inventory.
 *
 * Mock only (REFUND_FEATURES): the designs' finance sign-off before payout (`approval`
 * and the REJECTED status), refunds of a typed amount, and payout by BACS.
 */
export const REFUND_STATUSES = ['PENDING', 'SUCCEEDED', 'FAILED'];
export const REFUND_FEATURES = { approval: IS_MOCK, customAmount: IS_MOCK };
export const REFUND_METHODS = { ORIGINAL_PAYMENT: 'Original payment', BANK_TRANSFER: 'UK BACS transfer', ACCOUNT_CREDIT: 'Trade account credit' };
export const REFUND_REJECT_REASONS = ['Outside the 30-day return window', 'Items not returned', 'Items damaged by customer', 'Duplicate request', 'Other'];
const ACTOR = 'Eleanor Wright';

const searchText = (r) => [r.number, r.orderNumber, r.invoiceNumber, r.returnNumber, r.creditNoteNumber, r.reason, r.customer?.name, r.customer?.company].filter(Boolean).join(' ');

// ------------------------------------------------------------------------------- Mock

const refunds = createCollection(seed.map((r) => ({ ...r, kind: 'ORDER', items: [], history: [{ label: 'Refund requested', at: r.requestedAt, by: r.requestedBy }] })), {
  tabs: {
    ...Object.fromEntries(REFUND_STATUSES.map((s) => [s, (r) => r.status === s])),
    TO_APPROVE: (r) => r.approval === 'AWAITING',
    REJECTED: (r) => r.status === 'REJECTED',
  },
  search: searchText,
});
const now = () => new Date(MOCK_NOW).toISOString();
const step = (label, note) => (r) => ({ history: [...r.history, { label, at: now(), by: ACTOR, note }] });
let seq = 92;

/** A line's money for `quantity` units: each unit's share of the line, inc 20% VAT. */
const share = (line, quantity) => {
  const net = Math.round((pennies(line.lineTotalExVat) * quantity) / line.quantity);
  const vat = Math.round(net * 0.2);
  return { net: fromPennies(net), vat: fromPennies(vat), gross: fromPennies(net + vat) };
};

const mock = {
  list: (query) => refunds.list(query),
  counts: (query) => refunds.counts(query),
  get: (id) => refunds.get(id),
  async summary() {
    await delay(220);
    const all = refunds.items;
    const by = (fn) => all.filter(fn);
    const pending = by((r) => r.status === 'PENDING');
    const succeeded = by((r) => r.status === 'SUCCEEDED');
    const toApprove = by((r) => r.approval === 'AWAITING');
    const approved = by((r) => r.approval === 'APPROVED');
    return {
      total: all.length,
      refunded: sumMoney(succeeded.map((r) => r.amount)),
      pending: pending.length,
      toApprove: toApprove.length,
      toApproveValue: sumMoney(toApprove.map((r) => r.amount)),
      approved: approved.length,
      approvedValue: sumMoney(approved.map((r) => r.amount)),
      succeeded: succeeded.length,
      rejected: by((r) => r.status === 'REJECTED').length,
      failed: by((r) => r.status === 'FAILED').length,
      period: null,
    };
  },
  /** What can still be refunded on an order, in the API's shape; null when nothing was paid. */
  async refundable(orderId) {
    const order = await ordersService.get(orderId);
    const earlier = refunds.items.filter((r) => r.orderId === orderId && ['PENDING', 'SUCCEEDED'].includes(r.status));
    const paid = pennies(order.amountPaid ?? '0.00');
    if (order.paymentStatus !== 'PAID' || paid === 0) return { order, refundable: null };
    const lines = order.lines.map((l, i) => {
      const lineNumber = l.lineNumber ?? i + 1;
      const refundedQuantity = earlier.flatMap((r) => r.items).filter((x) => x.lineNumber === lineNumber).reduce((n, x) => n + x.quantity, 0);
      const refundableQuantity = order.refundStatus === 'REFUNDED' ? 0 : l.quantity - refundedQuantity;
      return { lineNumber, sku: l.sku, name: l.name, imageUrl: l.imageUrl, quantity: l.quantity, refundedQuantity, refundableQuantity, refundableGross: share(l, refundableQuantity).gross };
    });
    const deliveryVat = fromPennies(Math.round(pennies(order.deliveryExVat) * 0.2));
    const deliveryRefunded = order.refundStatus === 'REFUNDED' || earlier.some((r) => r.includeDelivery);
    const used = earlier.reduce((n, r) => n + pennies(r.amount), 0);
    return {
      order,
      refundable: {
        lines,
        delivery: { net: order.deliveryExVat, vat: deliveryVat, refundable: pennies(order.deliveryExVat) > 0 && !deliveryRefunded },
        remainingAmount: order.refundStatus === 'REFUNDED' ? '0.00' : fromPennies(Math.max(0, paid - used)),
      },
    };
  },
  /**
   * Partial refund calculator (design 165, mock only): net to refund and deduction ex VAT
   * → VAT and gross.
   */
  async calculate({ netExVat, deductionExVat = '0', orderTotal }) {
    await delay(80);
    const net = Math.max(0, pennies(netExVat || 0) - pennies(deductionExVat || 0));
    const vat = Math.round(net * 0.2);
    const gross = net + vat;
    return { netExVat: fromPennies(net), vatAmount: fromPennies(vat), grossIncVat: fromPennies(gross), exceedsOrder: orderTotal ? gross > pennies(orderTotal) : false };
  },
  /** By lines and delivery like the API, or `customAmount` (mock only). Waits for approval. */
  async create({ orderId, lines = [], includeDelivery = false, reason, customAmount, returnNumber }) {
    const { order, refundable } = await mock.refundable(orderId);
    if (!refundable) throw new ApiError({ code: 'NOT_REFUNDABLE', message: 'This order has no successful payment to refund.', status: 409 });
    let items = [];
    let amount = customAmount;
    if (!customAmount) {
      items = lines.map(({ lineNumber, quantity }) => {
        const line = refundable.lines.find((l) => l.lineNumber === lineNumber);
        if (quantity > line.refundableQuantity) throw new ApiError({ code: 'REFUND_INVALID', message: 'The refund can’t be made as requested.', status: 409, details: [{ code: 'QUANTITY_TOO_HIGH', lineNumber, refundable: line.refundableQuantity }] });
        return { lineNumber, sku: line.sku, name: line.name, imageUrl: line.imageUrl ?? null, quantity, ...share(order.lines[order.lines.findIndex((l, i) => (l.lineNumber ?? i + 1) === lineNumber)], quantity) };
      });
      const delivery = includeDelivery ? addMoney(refundable.delivery.net, refundable.delivery.vat) : '0.00';
      amount = addMoney(sumMoney(items.map((i) => i.gross)), delivery);
    }
    if (pennies(amount) <= 0) throw new ApiError({ code: 'REFUND_INVALID', message: 'Nothing to refund.', status: 409, details: [{ code: 'NOTHING_TO_REFUND' }] });
    seq += 1;
    return refunds.create({
      id: mockId('0110', 500 + seq), number: ref('REF', seq), orderId: order.id, orderNumber: order.orderNumber, invoiceNumber: order.invoiceNumber,
      returnNumber: returnNumber || null, customer: order.customer, status: 'PENDING', approval: 'AWAITING', kind: 'ORDER',
      type: amount === order.totalIncVat ? 'FULL' : 'PARTIAL', amount, items, includeDelivery, orderTotal: order.totalIncVat, reason,
      method: 'ORIGINAL_PAYMENT', requestedAt: now(), requestedBy: ACTOR, approvedBy: null, approvedAt: null, completedAt: null, providerReference: null,
      creditNoteNumber: null, rejectionReason: null, failureReason: null, history: [{ label: 'Refund created', at: now(), by: ACTOR }],
    });
  },
  async sync(id) {
    return refunds.get(id);
  },
  async approve(id, note) {
    return refunds.update(id, (r) => ({ approval: 'APPROVED', approvedBy: ACTOR, approvedAt: now(), ...step('Approved by finance', note)(r) }));
  },
  async reject(id, reason, note) {
    return refunds.update(id, (r) => ({ status: 'REJECTED', approval: null, rejectionReason: reason, ...step(`Rejected: ${reason}`, note)(r) }));
  },
  /** Send the money (design 166): to the card, or log a BACS transfer made at the bank. */
  async execute(id, { bacsReference } = {}) {
    return refunds.update(id, (r) => ({
      status: 'SUCCEEDED', approval: null, completedAt: now(),
      providerReference: bacsReference || `re_3Q${(Date.parse(r.requestedAt) % 100000).toString(36).toUpperCase()}`,
      ...step(bacsReference ? `BACS refund logged (${bacsReference})` : 'Stripe refund succeeded')(r),
    }));
  },
};

// ------------------------------------------------------------------------------- Live

const notYet = (module) => async () => {
  throw new ApiNotAvailableError({ module, phase: 'Phase 6 follow-up' });
};

/** Refunds have no reference in the API: the end of the id tells rows apart. */
const shortReference = (id) => `R-${id.slice(-8).toUpperCase()}`;

/** A refund from the API, in the screens' shape. */
function fromApi(r, lookup, names) {
  const order = lookup.get(r.orderId);
  const requestedBy = names.get(r.requestedById) ?? 'Staff member';
  return {
    id: r.id,
    number: shortReference(r.id),
    orderId: r.orderId,
    orderNumber: r.orderReference,
    paymentId: r.paymentId,
    invoiceNumber: order?.invoice?.reference ?? null,
    invoiceId: order?.invoice?.id ?? null,
    returnNumber: null,
    customer: order?.customer ?? null,
    kind: r.kind,
    status: r.status,
    approval: null,
    type: null,
    amount: r.amount,
    netAmount: r.netAmount,
    vatAmount: r.vatAmount,
    deliveryNet: r.deliveryNet,
    deliveryVat: r.deliveryVat,
    items: r.items,
    orderTotal: null,
    reason: r.reason,
    method: 'ORIGINAL_PAYMENT',
    requestedAt: r.createdAt,
    requestedBy,
    completedAt: r.succeededAt,
    lastSyncedAt: r.lastSyncedAt,
    providerReference: r.providerReference,
    creditNoteNumber: r.creditNote?.reference ?? null,
    creditNoteId: r.creditNote?.id ?? null,
    rejectionReason: null,
    failureReason: r.failureReason,
    history: [
      { label: 'Refund requested', at: r.createdAt, by: requestedBy },
      ...(r.status === 'SUCCEEDED' ? [{ label: 'Refund succeeded', at: r.succeededAt, by: 'Payment provider' }] : []),
      ...(r.status === 'FAILED' ? [{ label: 'Refund failed', at: r.lastSyncedAt ?? r.createdAt, by: 'Payment provider', note: r.failureReason }] : []),
      ...(r.creditNote ? [{ label: `Credit note ${r.creditNote.reference} issued`, at: r.succeededAt, by: 'System' }] : []),
    ],
  };
}

const one = async (promise) => {
  const [refund, lookup, names] = await Promise.all([promise, orderLookup(), staffNameLookup()]);
  return fromApi(refund, lookup, names);
};

const live = {
  async list({ tab, q = '', filters = {} } = {}) {
    if (filters['customer.type'] === 'GUEST') throw new ApiNotAvailableError({ module: 'Guest checkout', phase: 'Phase 5 follow-up' });
    const [rows, lookup, names] = await Promise.all([collectPages('/admin/refunds', { status: tab }), orderLookup(), staffNameLookup()]);
    const needle = q.trim().toLowerCase();
    const type = filters['customer.type'];
    return rows.map((r) => fromApi(r, lookup, names)).filter((r) => (!needle || searchText(r).toLowerCase().includes(needle)) && (!type || type === 'ALL' || r.customer?.type === type));
  },
  async counts({ q = '', filters = {} } = {}) {
    const type = filters['customer.type'];
    if (q.trim() || (type && type !== 'ALL')) {
      const rows = await live.list({ q, filters });
      return Object.fromEntries([['ALL', rows.length], ...REFUND_STATUSES.map((s) => [s, rows.filter((r) => r.status === s).length])]);
    }
    const [all, pending, succeeded, failed] = await Promise.all([undefined, ...REFUND_STATUSES].map((status) => countOf('/admin/refunds', { status })));
    return { ALL: all, PENDING: pending, SUCCEEDED: succeeded, FAILED: failed };
  },
  get: (id) => one(apiRequest(`/admin/refunds/${id}`)),
  /** Counts are for all time; the refunded amount is the last 30 days (reconciliation). */
  async summary() {
    const to = new Date();
    const from = new Date(to.getTime() - 30 * 86_400_000);
    const [counts, report] = await Promise.all([live.counts(), apiRequest(`/admin/payments/reconciliation${toQuery({ from: from.toISOString(), to: to.toISOString() })}`)]);
    return {
      total: counts.ALL,
      refunded: soleAmount(report.providers, 'refunded'),
      pending: counts.PENDING,
      toApprove: null,
      approved: null,
      succeeded: counts.SUCCEEDED,
      rejected: null,
      failed: counts.FAILED,
      period: 'last 30 days',
    };
  },
  async refundable(orderId) {
    const [order, money] = await Promise.all([ordersService.get(orderId), apiRequest(`/admin/payments/orders/${orderId}`)]);
    return { order, refundable: money.refundable };
  },
  calculate: notYet('Refund of a typed amount'),
  /** The provider is asked straight away: the answer is SUCCEEDED, PENDING or FAILED. */
  create: ({ orderId, lines = [], includeDelivery = false, reason, idempotencyKey }) =>
    one(apiRequest('/admin/refunds', { method: 'POST', body: { orderId, lines, includeDelivery, reason }, headers: { 'Idempotency-Key': idempotencyKey } })),
  sync: (id) => one(apiRequest(`/admin/refunds/${id}/sync`, { method: 'POST' })),
  approve: notYet('Refund approval'),
  reject: notYet('Refund approval'),
  execute: notYet('Refund approval'),
};

/** Refunds: backend Phase 6, live (docs/api/payments.md). */
export const refundsService = defineService({ module: 'Refunds', phase: 'Phase 6', mock, live });
