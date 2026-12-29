import { ApiError, ApiNotAvailableError } from '@/lib/api/errors';
import { apiRequest, toQuery } from '@/lib/api/http';
import { IS_MOCK } from '@/lib/config';
import { createCollection } from '@/lib/mock/collection';
import { invoices as mockInvoices, payments as seed } from '@/lib/mock/commerce';
import { delay } from '@/lib/mock/delay';
import { MOCK_NOW, sumMoney } from '@/lib/mock/seed';

import { collectPages, countOf, orderLookup } from './live';
import { defineService, withinDays } from './service';

/**
 * Payments (BBEW-Backend docs/api/payments.md, ADR 0010). One row per payment attempt.
 * AMOUNT_MISMATCH and DUPLICATE took money without paying the order: they are held until
 * staff refund them whole. Refunds show in `refundedAmount`, not in the status.
 */
export const PAYMENT_TXN_STATUSES = ['PENDING', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'AMOUNT_MISMATCH', 'DUPLICATE'];
export const HELD_STATUSES = ['AMOUNT_MISMATCH', 'DUPLICATE'];
/** Staff verification of a payment (designs 170 and 174): mock only, the API has none. */
export const VERIFICATION_STATUSES = ['VERIFIED', 'UNVERIFIED', 'NEEDS_REVIEW'];
export const PAYMENT_FEATURES = { verification: IS_MOCK };
export const PROVIDER_LABELS = { STRIPE: 'Stripe', PAYPAL: 'PayPal', FAKE: 'Test provider' };
/** Mock payment methods and live providers (the API gives the provider, not the method). */
export const PAYMENT_METHOD_LABELS = { STRIPE_CARD: 'Stripe card', PAYPAL: 'PayPal', BANK_TRANSFER: 'UK BACS', TRADE_INVOICE: 'Trade invoice (BACS)', STRIPE: 'Stripe', FAKE: 'Test payment' };

const isHeld = (p) => HELD_STATUSES.includes(p.status);
const isRefunded = (p) => Boolean(p.refundedAmount) && p.refundedAmount !== '0.00';
/** A held payment that still has money to give back. */
export const canRefundWhole = (p) => isHeld(p) && !isRefunded(p);

const TABS = {
  SUCCEEDED: (p) => p.status === 'SUCCEEDED',
  PENDING: (p) => p.status === 'PENDING',
  FAILED: (p) => p.status === 'FAILED',
  CANCELLED: (p) => p.status === 'CANCELLED',
  HELD: isHeld,
  REFUNDED: isRefunded,
};
const searchText = (p) => [p.reference, p.orderNumber, p.invoiceNumber, p.customer?.name, p.customer?.company, p.customer?.email].filter(Boolean).join(' ');

// ------------------------------------------------------------------------------- Mock

const payments = createCollection(seed, { tabs: { ...TABS, NEEDS_REVIEW: (p) => p.verification !== 'VERIFIED' }, search: searchText });
const now = () => new Date(MOCK_NOW).toISOString();
const scoped = (customerType) => payments.items.filter((p) => !customerType || p.customer.type === customerType);

const events = [
  { id: '0193f5e2-0112-7000-8000-000000000001', provider: 'STRIPE', eventId: 'evt_3Q8xK2LkdIwHu7ix', type: 'refund.updated', paymentId: null, receivedAt: '2026-12-18T07:42:00.000Z', processedAt: null, attempts: 3, lastError: 'No payment matches this reference.' },
];

const bucket = (list, amount) => ({ count: list.length, amount: sumMoney(list.map(amount)) });

const mock = {
  list: (query) => payments.list(query),
  counts: (query) => payments.counts(query),
  get: (id) => payments.get(id),
  /** Figures for the payments screens; `customerType` narrows to guests (design 61). */
  async summary({ customerType } = {}) {
    await delay(240);
    const all = scoped(customerType);
    const by = (fn) => all.filter(fn);
    const succeeded = by((p) => p.status === 'SUCCEEDED');
    const toVerify = by((p) => p.verification !== 'VERIFIED' && p.status !== 'FAILED');
    return {
      paid: succeeded.length,
      pending: by((p) => p.status === 'PENDING').length,
      failed: by((p) => p.status === 'FAILED').length,
      held: by(canRefundWhole).length,
      collected: sumMoney(succeeded.map((p) => p.amount)),
      stripeReceived: sumMoney(succeeded.filter((p) => p.provider === 'Stripe').map((p) => p.amount)),
      bacsSettled: sumMoney(succeeded.filter((p) => p.provider === 'Bank transfer').map((p) => p.amount)),
      pendingVerification: sumMoney(toVerify.map((p) => p.amount)),
      pendingVerificationCount: toVerify.length,
      invoices: by((p) => p.invoiceNumber).length,
      refunded: sumMoney(all.map((p) => p.refundedAmount)),
      refundCount: by(isRefunded).length,
      period: null,
    };
  },
  /** Mark a payment as checked against the provider or bank statement. */
  async verify(id, note) {
    return payments.update(id, { verification: 'VERIFIED', verifiedAt: now(), verifiedBy: 'Eleanor Wright', verificationNote: note || null });
  },
  async flag(id, note) {
    return payments.update(id, { verification: 'NEEDS_REVIEW', verificationNote: note });
  },
  /** Ask the provider for the latest state (mock: updates the sync time). */
  async sync(id) {
    return payments.update(id, { lastSyncedAt: now() });
  },
  /** Give back a held payment in full. */
  async refundHeld(id) {
    const current = await payments.get(id);
    if (!canRefundWhole(current)) throw new ApiError({ code: 'NOT_REFUNDABLE', message: 'This payment has already been refunded.', status: 409 });
    return payments.update(id, { refundedAmount: current.amount });
  },
  /** Totals per provider for the last `days` days, and what needs attention. */
  async reconciliation(days = 30) {
    await delay(300);
    const recent = payments.items.filter((p) => p.provider !== 'Bank transfer' && withinDays(p.createdAt, days, MOCK_NOW));
    const providers = [['PAYPAL', 'PayPal'], ['STRIPE', 'Stripe']].map(([provider, label]) => {
      const mine = recent.filter((p) => p.provider === label);
      const received = bucket(mine.filter((p) => p.status === 'SUCCEEDED'), (p) => p.amount);
      const refunded = bucket(mine.filter((p) => p.status === 'SUCCEEDED' && isRefunded(p)), (p) => p.refundedAmount);
      return {
        provider,
        received,
        refunded,
        net: (Number(received.amount) - Number(refunded.amount)).toFixed(2),
        heldMismatch: bucket(mine.filter((p) => p.status === 'AMOUNT_MISMATCH'), (p) => p.amount),
        heldDuplicate: bucket(mine.filter((p) => p.status === 'DUPLICATE'), (p) => p.amount),
        refundsPending: { count: 0, amount: '0.00' },
        refundsFailed: { count: 0, amount: '0.00' },
      };
    });
    return {
      providers,
      attention: {
        heldPayments: payments.items.filter(canRefundWhole).map((p) => ({ paymentId: p.id, orderId: p.orderId, orderReference: p.orderNumber, status: p.status, provider: p.provider.toUpperCase(), amount: p.amount, refundedAmount: p.refundedAmount })),
        paidOrdersWithoutInvoice: [],
        cancelledPaidOrders: [],
        unprocessedEvents: events.filter((e) => !e.processedAt).length,
      },
    };
  },
  /** Provider webhook events that failed to process. */
  async failedEvents() {
    await delay(200);
    return structuredClone(events.filter((e) => !e.processedAt));
  },
  async retryEvent(id) {
    await delay(400);
    const event = events.find((e) => e.id === id);
    Object.assign(event, { processedAt: now(), lastError: null, attempts: event.attempts + 1 });
    return structuredClone(event);
  },
  /** Invoice of a payment, for its "Open invoice" link. */
  invoiceId: (p) => mockInvoices.find((i) => i.number === p.invoiceNumber)?.id ?? null,
};

// ------------------------------------------------------------------------------- Live

const notYet = (module) => async () => {
  throw new ApiNotAvailableError({ module, phase: 'Phase 6 follow-up' });
};
function refuseGuests(type) {
  if (type === 'GUEST') throw new ApiNotAvailableError({ module: 'Guest checkout', phase: 'Phase 5 follow-up' });
}

/** A payment attempt from the API, in the screens' shape. */
function fromApi(p, lookup) {
  const order = lookup.get(p.orderId);
  return {
    id: p.id,
    reference: p.captureReference ?? p.providerReference ?? p.id,
    orderId: p.orderId,
    orderNumber: p.orderReference,
    invoiceNumber: order?.invoice?.reference ?? null,
    invoiceId: order?.invoice?.id ?? null,
    customer: order?.customer ?? null,
    provider: PROVIDER_LABELS[p.provider] ?? p.provider,
    method: p.provider,
    cardLast4: null,
    amount: p.amount,
    // Set only when the provider took something else (AMOUNT_MISMATCH).
    providerAmount: p.providerAmount && p.providerAmount !== p.amount ? p.providerAmount : null,
    refundedAmount: p.refundedAmount,
    status: p.status,
    verification: null,
    failureReason: p.failureReason,
    createdAt: p.createdAt,
    succeededAt: p.succeededAt,
    lastSyncedAt: p.lastSyncedAt,
  };
}

const one = async (promise, options) => {
  const [payment, lookup] = await Promise.all([promise, orderLookup(options)]);
  return fromApi(payment, lookup);
};

const periodQuery = (days) => {
  const to = new Date();
  return toQuery({ from: new Date(to.getTime() - days * 86_400_000).toISOString(), to: to.toISOString() });
};

/**
 * One figure from per-provider totals. The API gives no grand total and the panel never
 * adds money up, so with several active providers it is null ("—").
 */
export function soleAmount(providers, key) {
  const active = providers.filter((p) => p[key].count > 0);
  if (active.length === 0) return '0.00';
  return active.length === 1 ? active[0][key].amount : null;
}

const live = {
  async list({ tab = 'ALL', q = '', filters = {} } = {}) {
    refuseGuests(filters['customer.type']);
    const statuses = tab === 'HELD' ? HELD_STATUSES : [tab === 'ALL' || tab === 'REFUNDED' ? undefined : tab];
    const [lookup, ...pages] = await Promise.all([orderLookup(), ...statuses.map((status) => collectPages('/admin/payments', { status }))]);
    const needle = q.trim().toLowerCase();
    const type = filters['customer.type'];
    return pages
      .flat()
      .map((p) => fromApi(p, lookup))
      .filter((p) => (tab !== 'REFUNDED' || isRefunded(p)) && (!needle || searchText(p).toLowerCase().includes(needle)) && (!type || type === 'ALL' || p.customer?.type === type))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  },
  async counts({ q = '', filters = {} } = {}) {
    const type = filters['customer.type'];
    if (q.trim() || (type && type !== 'ALL')) {
      const rows = await live.list({ q, filters });
      return Object.fromEntries([['ALL', rows.length], ...Object.entries(TABS).map(([tab, test]) => [tab, rows.filter(test).length])]);
    }
    // Refunded payments have no filter in the API, so that tab has no count.
    const [all, pending, succeeded, failed, cancelled, mismatch, duplicate] = await Promise.all([undefined, ...PAYMENT_TXN_STATUSES].map((status) => countOf('/admin/payments', { status })));
    return { ALL: all, PENDING: pending, SUCCEEDED: succeeded, FAILED: failed, CANCELLED: cancelled, HELD: mismatch + duplicate };
  },
  get: (id) => one(apiRequest(`/admin/payments/${id}`)),
  /** Counts are for all time; money is the last 30 days, from the reconciliation report. */
  async summary({ customerType } = {}) {
    refuseGuests(customerType);
    const [report, counts, invoices, refundCount] = await Promise.all([
      live.reconciliation(30),
      live.counts(),
      countOf('/admin/invoices').catch(() => null),
      countOf('/admin/refunds', { status: 'SUCCEEDED' }),
    ]);
    const stripe = report.providers.find((p) => p.provider === 'STRIPE');
    return {
      paid: counts.SUCCEEDED,
      pending: counts.PENDING,
      failed: counts.FAILED,
      held: report.attention.heldPayments.length,
      collected: soleAmount(report.providers, 'received'),
      stripeReceived: stripe?.received.amount ?? '0.00',
      bacsSettled: null,
      pendingVerification: null,
      pendingVerificationCount: null,
      invoices,
      refunded: soleAmount(report.providers, 'refunded'),
      refundCount,
      period: 'last 30 days',
    };
  },
  verify: notYet('Payment verification'),
  flag: notYet('Payment verification'),
  sync: (id) => one(apiRequest(`/admin/payments/${id}/sync`, { method: 'POST' }), { fresh: true }),
  async refundHeld(id, { reason, idempotencyKey }) {
    await apiRequest(`/admin/payments/${id}/refund`, { method: 'POST', body: { reason }, headers: { 'Idempotency-Key': idempotencyKey } });
    return live.get(id);
  },
  reconciliation: (days = 30) => apiRequest(`/admin/payments/reconciliation${periodQuery(days)}`),
  failedEvents: async () => (await apiRequest(`/admin/payments/events${toQuery({ state: 'FAILED', pageSize: 20 })}`)).items,
  retryEvent: (id) => apiRequest(`/admin/payments/events/${id}/retry`, { method: 'POST' }),
  invoiceId: (p) => p.invoiceId,
};

/** Payments module: backend Phase 6, live (docs/api/payments.md). */
export const paymentsService = defineService({ module: 'Payments', phase: 'Phase 6', mock, live });
