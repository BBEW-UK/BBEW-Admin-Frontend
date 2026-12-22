import { createCollection } from '@/lib/mock/collection';
import { payments as seed } from '@/lib/mock/commerce';
import { delay } from '@/lib/mock/delay';
import { MOCK_NOW, sumMoney } from '@/lib/mock/seed';

import { defineService } from './service';

/** Provider payment statuses (Stripe, PayPal, bank transfer). Separate from order status. */
export const PAYMENT_TXN_STATUSES = ['SUCCEEDED', 'PENDING', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED', 'CANCELLED'];
/** Staff verification of a payment (designs 170 and 174). */
export const VERIFICATION_STATUSES = ['VERIFIED', 'UNVERIFIED', 'NEEDS_REVIEW'];
export const PAYMENT_METHOD_LABELS = { STRIPE_CARD: 'Stripe card', PAYPAL: 'PayPal', BANK_TRANSFER: 'UK BACS', TRADE_INVOICE: 'Trade invoice (BACS)' };

const payments = createCollection(seed, {
  tabs: {
    SUCCEEDED: (p) => p.status === 'SUCCEEDED',
    PENDING: (p) => p.status === 'PENDING',
    FAILED: (p) => p.status === 'FAILED',
    REFUNDED: (p) => ['REFUNDED', 'PARTIALLY_REFUNDED'].includes(p.status),
    NEEDS_REVIEW: (p) => p.verification !== 'VERIFIED',
  },
  search: (p) => [p.reference, p.orderNumber, p.invoiceNumber, p.customer.name, p.customer.company, p.customer.email].filter(Boolean).join(' '),
});
const now = () => new Date(MOCK_NOW).toISOString();
const scoped = (customerType) => payments.items.filter((p) => !customerType || p.customer.type === customerType);

const mock = {
  list: (query) => payments.list(query),
  counts: (query) => payments.counts(query),
  get: (id) => payments.get(id),
  /** Figures for the payments screens; `customerType` narrows to guests (design 61). */
  async summary({ customerType } = {}) {
    await delay(240);
    const all = scoped(customerType);
    const by = (fn) => all.filter(fn);
    const succeeded = by((p) => p.status === 'SUCCEEDED' || p.status === 'PARTIALLY_REFUNDED');
    return {
      paid: succeeded.length,
      pending: by((p) => p.status === 'PENDING').length,
      failed: by((p) => p.status === 'FAILED').length,
      collected: sumMoney(succeeded.map((p) => p.amount)),
      stripeVerified: sumMoney(by((p) => p.provider === 'Stripe' && p.verification === 'VERIFIED' && p.status === 'SUCCEEDED').map((p) => p.amount)),
      bacsSettled: sumMoney(by((p) => p.provider === 'Bank transfer' && p.status === 'SUCCEEDED').map((p) => p.amount)),
      pendingVerification: sumMoney(by((p) => p.verification !== 'VERIFIED' && p.status !== 'FAILED').map((p) => p.amount)),
      pendingVerificationCount: by((p) => p.verification !== 'VERIFIED' && p.status !== 'FAILED').length,
      invoices: by((p) => p.invoiceNumber).length,
      refunded: sumMoney(all.map((p) => p.refundedAmount)),
      refundCount: by((p) => p.refundedAmount !== '0.00').length,
      exceptions: by((p) => p.verification === 'NEEDS_REVIEW').length,
      duplicateBlocks: 0,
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
};

export const paymentsService = defineService({ module: 'Payments', phase: 'Phase 5', mock });
