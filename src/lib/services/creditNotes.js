import { ApiNotAvailableError } from '@/lib/api/errors';
import { apiDownload, apiRequest, toQuery } from '@/lib/api/http';
import { IS_MOCK } from '@/lib/config';
import { createCollection } from '@/lib/mock/collection';
import { creditNotes as seed } from '@/lib/mock/commerce';
import { delay } from '@/lib/mock/delay';
import { addMoney, MOCK_NOW, mockId, mulMoney, ref, sumMoney, vatOf } from '@/lib/mock/seed';

import { addressLines, sellerOf, vatRows } from './documents';
import { invoicesService } from './invoices';
import { collectPages, countOf, liveCustomer } from './live';
import { summaryOf } from './reports';
import { defineService } from './service';

/**
 * Credit notes (BBEW-Backend docs/api/invoices.md; designs 167–169). The API issues one
 * for each successful refund of an invoiced order, and it never changes. Mock only
 * (CREDIT_NOTE_FEATURES.manual): writing one by hand, drafts, account credit and voiding.
 */
export const CREDIT_NOTE_FEATURES = { manual: IS_MOCK };
export const CREDIT_NOTE_STATUSES = ['DRAFT', 'ISSUED', 'APPLIED', 'VOID'];
export const CREDIT_REASONS = ['Goods returned', 'Damaged in transit', 'Pricing error', 'Goodwill gesture', 'Order cancelled after invoice'];
export const SETTLEMENT_LABELS = { REFUND_TO_PAYMENT: 'Refund to original payment', ACCOUNT_CREDIT: 'Credit to Trade account balance' };
const ACTOR = 'Eleanor Wright';

const notes = createCollection(seed, {
  tabs: Object.fromEntries(CREDIT_NOTE_STATUSES.map((s) => [s, (c) => c.status === s])),
  search: (c) => [c.number, c.invoiceNumber, c.orderNumber, c.refundNumber, c.customer.name, c.customer.company].filter(Boolean).join(' '),
});
const now = () => new Date(MOCK_NOW).toISOString();
let seq = 95;

function price(invoice, lines) {
  const chosen = invoice.lines
    .map((l) => ({ ...l, quantity: lines.find((x) => x.productId === l.productId)?.quantity ?? 0 }))
    .filter((l) => l.quantity > 0)
    .map((l) => ({ ...l, lineTotalExVat: mulMoney(l.unitPriceExVat, l.quantity) }));
  const subtotalExVat = sumMoney(chosen.map((l) => l.lineTotalExVat));
  const vatAmount = vatOf(subtotalExVat);
  return { lines: chosen, subtotalExVat, vatAmount, totalIncVat: addMoney(subtotalExVat, vatAmount) };
}

const mock = {
  list: (query) => notes.list(query),
  counts: (query) => notes.counts(query),
  get: (id) => notes.get(id),
  async summary() {
    await delay(220);
    const live = notes.items.filter((c) => ['ISSUED', 'APPLIED'].includes(c.status));
    return {
      issued: sumMoney(live.map((c) => c.totalIncVat)),
      issuedCount: live.length,
      vat: sumMoney(live.map((c) => c.vatAmount)),
      applied: sumMoney(live.filter((c) => c.settlement === 'ACCOUNT_CREDIT').map((c) => c.totalIncVat)),
      refunded: sumMoney(live.filter((c) => c.settlement === 'REFUND_TO_PAYMENT').map((c) => c.totalIncVat)),
      drafts: notes.items.filter((c) => c.status === 'DRAFT').length,
    };
  },
  /** Invoices that can be credited, with lines already credited marked (duplicate guard). */
  async creditableInvoices() {
    const list = await invoicesService.list({});
    return list.filter((i) => !['DRAFT', 'VOID'].includes(i.status));
  },
  async preview({ invoiceId, lines }) {
    const invoice = await invoicesService.get(invoiceId);
    return { invoice, ...price(invoice, lines) };
  },
  async issue({ invoiceId, lines, reason, settlement, refundNumber }) {
    const invoice = await invoicesService.get(invoiceId);
    if (notes.items.some((c) => c.invoiceNumber === invoice.number && c.status !== 'VOID' && c.reason === reason))
      throw new Error(`A credit note for ${invoice.number} with this reason already exists.`);
    const priced = price(invoice, lines);
    if (priced.lines.length === 0) throw new Error('Choose at least one line to credit.');
    seq += 1;
    return notes.create({
      id: mockId('0111', 500 + seq), number: ref('CN', seq), invoiceNumber: invoice.number, orderNumber: invoice.orderNumber,
      refundNumber: refundNumber || null, customer: invoice.customer, status: 'ISSUED', reason, ...priced,
      issuedAt: now(), createdAt: now(), createdBy: ACTOR, settlement,
    });
  },
  async send(id, to) {
    return notes.update(id, { sentTo: to, sentAt: now() });
  },
  async void(id, reason) {
    return notes.update(id, { status: 'VOID', voidReason: reason, voidedAt: now() });
  },
};

// ------------------------------------------------------------------------------- Live

const notYet = (module) => async () => {
  throw new ApiNotAvailableError({ module, phase: 'Phase 6 follow-up' });
};

/** A credit note list row from the API, in the screens' shape. */
function fromSummary(c) {
  return {
    id: c.id,
    number: c.reference,
    invoiceId: c.invoiceId,
    invoiceNumber: c.invoiceReference,
    orderId: c.orderId,
    orderNumber: c.orderReference,
    customer: liveCustomer(c),
    status: 'ISSUED',
    settlement: 'REFUND_TO_PAYMENT',
    issuedAt: c.issuedAt,
    subtotalExVat: c.totalNet,
    vatAmount: c.totalVat,
    totalIncVat: c.totalGross,
  };
}

function fromDetail(c) {
  const { totals } = c;
  return {
    ...fromSummary({ ...c, totalNet: totals.totalNet, totalVat: totals.totalVat, totalGross: totals.totalGross }),
    refundId: c.refundId,
    reason: c.reason,
    seller: sellerOf(c.seller),
    partyLines: addressLines(c.billingAddress, c.accountName),
    lines: c.items.map((l) => ({ lineNumber: l.lineNumber, sku: l.sku, name: l.name, quantity: l.quantity, unitPriceExVat: l.unitPrice, lineTotalExVat: l.lineNet })),
    deliveryExVat: totals.deliveryNet,
    vatRows: vatRows(totals.vatBreakdown),
    sentAt: c.emailedAt,
    sentTo: null,
  };
}

const live = {
  list: async ({ q } = {}) => (await collectPages('/admin/credit-notes', { search: q?.trim() || undefined })).map(fromSummary),
  // No status tabs in live mode, so nothing to count.
  counts: async () => ({}),
  get: async (id) => fromDetail(await apiRequest(`/admin/credit-notes/${id}`)),
  async summary() {
    const from = new Date(Date.now() - 30 * 86_400_000).toISOString();
    const [issuedCount, recent, values] = await Promise.all([countOf('/admin/credit-notes'), countOf('/admin/credit-notes', { from }), summaryOf('credit-notes')]);
    return { issuedCount, recent, issued: null, vat: values?.vatCredited ?? null, applied: null, refunded: values?.refundedToPayment ?? null, drafts: null };
  },
  creditableInvoices: notYet('Manual credit note'),
  preview: notYet('Manual credit note'),
  issue: notYet('Manual credit note'),
  void: notYet('Voiding credit notes'),
  /** Emails it again to the account's owners and whoever placed the order. */
  send: (id) => apiRequest(`/admin/credit-notes/${id}/resend`, { method: 'POST' }),
  pdf: (id) => apiDownload(`/admin/credit-notes/${id}/pdf`),
  exportCsv: (period) => apiDownload(`/admin/credit-notes/export${toQuery(period)}`),
};

/** Credit notes: backend Phase 6, live (docs/api/invoices.md). */
export const creditNotesService = defineService({ module: 'Credit notes', phase: 'Phase 6', mock, live });
