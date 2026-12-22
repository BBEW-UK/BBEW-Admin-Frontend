import { createCollection } from '@/lib/mock/collection';
import { refunds as seed } from '@/lib/mock/commerce';
import { delay } from '@/lib/mock/delay';
import { fromPennies, MOCK_NOW, mockId, pennies, ref, sumMoney } from '@/lib/mock/seed';

import { ordersService } from './orders';
import { defineService } from './service';

/** Refund lifecycle (designs 120–124, 165, 166). Refunds never restock inventory. */
export const REFUND_STATUSES = ['PENDING', 'APPROVED', 'PROCESSING', 'COMPLETED', 'REJECTED', 'FAILED'];
export const REFUND_METHODS = { ORIGINAL_PAYMENT: 'Original payment (Stripe)', BANK_TRANSFER: 'UK BACS transfer', ACCOUNT_CREDIT: 'Trade account credit' };
export const REFUND_REJECT_REASONS = ['Outside the 30-day return window', 'Items not returned', 'Items damaged by customer', 'Duplicate request', 'Other'];
const ACTOR = 'Eleanor Wright';

const refunds = createCollection(seed.map((r) => ({ ...r, history: [{ label: 'Refund requested', at: r.requestedAt, by: r.requestedBy }] })), {
  tabs: {
    ...Object.fromEntries(REFUND_STATUSES.map((s) => [s, (r) => r.status === s])),
    CLOSED: (r) => ['COMPLETED', 'REJECTED'].includes(r.status),
  },
  search: (r) => [r.number, r.orderNumber, r.invoiceNumber, r.returnNumber, r.creditNoteNumber, r.customer.name, r.customer.company].filter(Boolean).join(' '),
});
const now = () => new Date(MOCK_NOW).toISOString();
const step = (label, note) => (r) => ({ history: [...r.history, { label, at: now(), by: ACTOR, note }] });
let seq = 92;

const mock = {
  list: (query) => refunds.list(query),
  counts: (query) => refunds.counts(query),
  get: (id) => refunds.get(id),
  async summary() {
    await delay(220);
    const all = refunds.items;
    const by = (s) => all.filter((r) => r.status === s);
    return {
      total: all.length,
      refunded: sumMoney(by('COMPLETED').map((r) => r.amount)),
      pending: by('PENDING').length,
      pendingValue: sumMoney(by('PENDING').map((r) => r.amount)),
      approved: by('APPROVED').length,
      approvedValue: sumMoney(by('APPROVED').map((r) => r.amount)),
      processing: by('PROCESSING').length,
      processingValue: sumMoney(by('PROCESSING').map((r) => r.amount)),
      completed: by('COMPLETED').length,
      completedFull: by('COMPLETED').filter((r) => r.type === 'FULL').length,
      rejected: by('REJECTED').length,
      failed: by('FAILED').length,
    };
  },
  /**
   * Partial refund calculator (design 165): net to refund and deduction ex VAT → VAT and
   * gross. The server repeats this; the browser never does money arithmetic.
   */
  async calculate({ netExVat, deductionExVat = '0', orderTotal }) {
    await delay(80);
    const net = Math.max(0, pennies(netExVat || 0) - pennies(deductionExVat || 0));
    const vat = Math.round(net * 0.2);
    const gross = net + vat;
    return { netExVat: fromPennies(net), vatAmount: fromPennies(vat), grossIncVat: fromPennies(gross), exceedsOrder: orderTotal ? gross > pennies(orderTotal) : false };
  },
  async create({ orderId, returnNumber, amount, type, reason, method, note }) {
    const order = await ordersService.get(orderId);
    seq += 1;
    return refunds.create({
      id: mockId('0110', 500 + seq), number: ref('REF', seq), orderId: order.id, orderNumber: order.orderNumber, invoiceNumber: order.invoiceNumber,
      returnNumber: returnNumber || null, customer: order.customer, status: 'PENDING', type, amount, orderTotal: order.totalIncVat, reason,
      method, requestedAt: now(), requestedBy: ACTOR, approvedBy: null, approvedAt: null, completedAt: null, providerReference: null,
      creditNoteNumber: null, rejectionReason: null, failureReason: null, history: [{ label: 'Refund created', at: now(), by: ACTOR, note }],
    });
  },
  async approve(id, note) {
    return refunds.update(id, (r) => ({ status: 'APPROVED', approvedBy: ACTOR, approvedAt: now(), ...step('Approved by finance', note)(r) }));
  },
  async reject(id, reason, note) {
    return refunds.update(id, (r) => ({ status: 'REJECTED', rejectionReason: reason, ...step(`Rejected: ${reason}`, note)(r) }));
  },
  /** Send the money (design 166): Stripe refund, or log a BACS transfer made at the bank. */
  async execute(id, { bacsReference } = {}) {
    return refunds.update(id, (r) => ({
      status: 'COMPLETED', completedAt: now(),
      providerReference: bacsReference || `re_3Q${(Date.parse(r.requestedAt) % 100000).toString(36).toUpperCase()}`,
      ...step(bacsReference ? `BACS refund logged (${bacsReference})` : 'Stripe refund succeeded')(r),
    }));
  },
  async linkCreditNote(id, number) {
    return refunds.update(id, (r) => ({ creditNoteNumber: number, ...step(`Credit note ${number} issued`)(r) }));
  },
};

export const refundsService = defineService({ module: 'Refunds', phase: 'Phase 6', mock });
