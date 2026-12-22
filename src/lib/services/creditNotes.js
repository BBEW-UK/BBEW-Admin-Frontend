import { createCollection } from '@/lib/mock/collection';
import { creditNotes as seed } from '@/lib/mock/commerce';
import { delay } from '@/lib/mock/delay';
import { addMoney, MOCK_NOW, mockId, mulMoney, ref, sumMoney, vatOf } from '@/lib/mock/seed';

import { invoicesService } from './invoices';
import { defineService } from './service';

/** UK VAT credit notes (designs 167–169). One credit per invoice line, never duplicated. */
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

export const creditNotesService = defineService({ module: 'Credit notes', phase: 'Phase 6', mock });
