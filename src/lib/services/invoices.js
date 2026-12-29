import { ApiError, ApiNotAvailableError } from '@/lib/api/errors';
import { apiDownload, apiRequest, toQuery } from '@/lib/api/http';
import { IS_MOCK } from '@/lib/config';
import { createCollection } from '@/lib/mock/collection';
import { commerceProducts, invoices as seed, parties } from '@/lib/mock/commerce';
import { delay } from '@/lib/mock/delay';
import { addMoney, fromPennies, MOCK_NOW, mockId, mulMoney, pennies, ref, sumMoney, vatOf } from '@/lib/mock/seed';

import { addressLines, sellerOf, vatRows } from './documents';
import { collectPages, countOf, liveCustomer, orderLookup } from './live';
import { summaryOf } from './reports';
import { defineService, eachOf } from './service';

/**
 * Invoices (BBEW-Backend docs/api/invoices.md; designs 153–156). The API issues one per
 * order when its payment succeeds, so a live invoice is always PAID and never changes:
 * refunds correct it with a credit note. Mock only (INVOICE_FEATURES.manual): drafts,
 * payment terms, recording payments, voiding, and the statuses that go with them.
 */
export const INVOICE_FEATURES = { manual: IS_MOCK };
export const INVOICE_STATUSES = ['DRAFT', 'ISSUED', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'UNPAID', 'CREDITED', 'VOID'];

/** List tabs: who was billed, and drafts. Customers are account holders: Trade and Retail. */
const INVOICE_TAB_TESTS = {
  CUSTOMER: (i) => i.customer.type !== 'GUEST',
  TRADE: (i) => i.customer.type === 'TRADE',
  GUEST: (i) => i.customer.type === 'GUEST',
  RETAIL: (i) => i.customer.type === 'REGULAR',
  DRAFT: (i) => i.status === 'DRAFT',
};
export const INVOICE_TABS = [
  { value: 'CUSTOMER', label: 'Customer' },
  { value: 'TRADE', label: 'Trade' },
  { value: 'GUEST', label: 'Guest' },
  { value: 'RETAIL', label: 'Retail' },
  { value: 'DRAFT', label: 'Draft' },
];
export const VOID_REASONS = ['Issued in error', 'Duplicate invoice', 'Order cancelled before payment', 'Wrong customer details'];

const invoices = createCollection(seed, {
  tabs: INVOICE_TAB_TESTS,
  search: (i) => [i.number, i.orderNumber, i.customer.name, i.customer.company, i.customer.code, i.poReference].filter(Boolean).join(' '),
});
const now = () => new Date(MOCK_NOW).toISOString();
let seq = 870;

function price(lines) {
  const priced = lines.map((l) => {
    const p = commerceProducts.find((x) => x.id === l.productId);
    const unit = l.unitPriceExVat ?? p.tradePriceExVat;
    return { productId: p.id, sku: p.sku, name: p.name, imageUrl: p.imageUrl, brand: p.brand, unit: p.unit, quantity: l.quantity, unitPriceExVat: unit, regularUnitExVat: p.priceExVat, discountExVat: '0.00', lineTotalExVat: mulMoney(unit, l.quantity) };
  });
  const subtotalExVat = sumMoney(priced.map((l) => l.lineTotalExVat));
  return { lines: priced, subtotalExVat, discountExVat: '0.00' };
}

const mock = {
  list: (query) => invoices.list(query),
  counts: (query) => invoices.counts(query),
  get: (id) => invoices.get(id),
  async summary() {
    await delay(240);
    const all = invoices.items;
    const by = (fn) => all.filter(fn);
    return {
      total: all.length,
      draft: by((i) => i.status === 'DRAFT').length,
      outstanding: sumMoney(by((i) => !['PAID', 'VOID', 'CREDITED', 'DRAFT'].includes(i.status)).map((i) => i.balance)),
      overdue: by((i) => i.status === 'OVERDUE').length,
      overdueValue: sumMoney(by((i) => i.status === 'OVERDUE').map((i) => i.balance)),
      paidValue: sumMoney(by((i) => i.status === 'PAID').map((i) => i.totalIncVat)),
      vatCollected: sumMoney(by((i) => i.status === 'PAID').map((i) => i.vatAmount)),
    };
  },
  /** Price lines for the draft editor (design 154). */
  async quote({ lines, deliveryExVat = '0.00' }) {
    await delay(120);
    const draft = price(lines);
    const net = addMoney(draft.subtotalExVat, deliveryExVat);
    const vatAmount = vatOf(net);
    return { ...draft, deliveryExVat, vatAmount, totalIncVat: addMoney(net, vatAmount) };
  },
  async saveDraft({ id, customerId, lines, deliveryExVat = '0.00', poReference, dueDays = 30 }) {
    const party = parties.find((p) => p.id === customerId);
    const totals = await mock.quote({ lines, deliveryExVat });
    const body = {
      customer: { id: party.id, code: party.code, type: party.type, name: party.name, company: party.company, email: party.email, phone: party.phone, accountType: party.type === 'TRADE' ? 'TRADE' : 'RETAIL' },
      ...totals,
      amountPaid: '0.00',
      balance: totals.totalIncVat,
      poReference: poReference || null,
      dueAt: new Date(MOCK_NOW + dueDays * 86400000).toISOString(),
      terms: dueDays ? `Net ${dueDays}` : 'Due on receipt',
      sentTo: party.email,
    };
    if (id) return invoices.update(id, body);
    seq += 1;
    return invoices.create({ id: mockId('0105', 1000 + seq), number: ref('INV', seq), orderId: null, orderNumber: null, issuedAt: now(), status: 'DRAFT', sentAt: null, ...body });
  },
  async issue(id) {
    const invoice = invoices.items.find((i) => i.id === id);
    if (invoice && invoice.status !== 'DRAFT') throw new ApiError({ code: 'NOT_A_DRAFT', message: 'Only drafts can be approved.', status: 409 });
    return invoices.update(id, (i) => ({ status: 'ISSUED', issuedAt: now(), history: [...(i.history ?? []), { label: 'Invoice issued', at: now() }] }));
  },
  /** Approve several drafts at once: each is issued to its customer. */
  issueMany: (ids) => eachOf(ids, mock.issue),
  /** Record a payment against the invoice (design 155). Amount is a decimal string. */
  async recordPayment(id, { amount, method, reference, paidOn }) {
    return invoices.update(id, (i) => {
      const paid = addMoney(i.amountPaid, amount);
      const balance = fromPennies(Math.max(0, pennies(i.totalIncVat) - pennies(paid)));
      return {
        amountPaid: paid,
        balance,
        status: balance === '0.00' ? 'PAID' : 'PARTIALLY_PAID',
        payments: [...(i.payments ?? []), { amount, method, reference, paidOn: paidOn || now() }],
      };
    });
  },
  async send(id, { to, message }) {
    return invoices.update(id, { sentTo: to, sentAt: now(), sendMessage: message || null });
  },
  async void(id, reason, note) {
    return invoices.update(id, { status: 'VOID', voidReason: [reason, note].filter(Boolean).join(' · '), voidedAt: now() });
  },
  async parties() {
    await delay(120);
    return structuredClone(parties.filter((p) => p.type !== 'GUEST'));
  },
  async products(q = '') {
    await delay(120);
    const needle = q.trim().toLowerCase();
    return structuredClone(commerceProducts.filter((p) => !needle || `${p.name} ${p.sku} ${p.brand}`.toLowerCase().includes(needle)));
  },
};

// ------------------------------------------------------------------------------- Live

const notYet = (module) => async () => {
  throw new ApiNotAvailableError({ module, phase: 'Phase 6 follow-up' });
};

/** An invoice list row from the API, in the screens' shape. */
function fromSummary(i, lookup) {
  return {
    id: i.id,
    number: i.reference,
    orderId: i.orderId,
    orderNumber: i.orderReference,
    // The summary has no account type; the order lookup does.
    customer: lookup?.get(i.orderId)?.customer ?? liveCustomer(i),
    issuedAt: i.issuedAt,
    status: 'PAID',
    netExVat: i.totalNet,
    vatAmount: i.totalVat,
    totalIncVat: i.totalGross,
    amountPaid: i.totalGross,
    balance: '0.00',
    poReference: null,
  };
}

function fromDetail(i, creditNotes) {
  const { totals } = i;
  return {
    ...fromSummary({ ...i, totalNet: totals.totalNet, totalVat: totals.totalVat, totalGross: totals.totalGross }),
    taxPointAt: i.taxPointAt,
    dueAt: null,
    terms: 'Paid at checkout',
    poReference: i.poReference,
    seller: sellerOf(i.seller),
    partyLines: addressLines(i.billingAddress, i.accountName),
    lines: i.items.map((l) => ({ lineNumber: l.lineNumber, sku: l.sku, name: l.name, quantity: l.quantity, unitPriceExVat: l.unitPrice, lineTotalExVat: l.lineNet })),
    subtotalExVat: totals.subtotalNet,
    discountExVat: totals.discountTotal,
    deliveryExVat: totals.deliveryNet,
    vatRows: vatRows(totals.vatBreakdown),
    sentAt: i.emailedAt,
    sentTo: null,
    payments: [{ amount: totals.totalGross, method: 'Checkout payment', paidOn: i.taxPointAt }],
    creditNotes: creditNotes.map((c) => ({ id: c.id, number: c.reference, issuedAt: c.issuedAt, totalIncVat: c.totalGross })),
  };
}

const live = {
  async list({ q, filters = {} } = {}) {
    const type = filters['customer.type'];
    if (type === 'GUEST') throw new ApiNotAvailableError({ module: 'Guest checkout', phase: 'Phase 5 follow-up' });
    const [rows, lookup] = await Promise.all([collectPages('/admin/invoices', { search: q?.trim() || undefined }), orderLookup()]);
    return rows.map((i) => fromSummary(i, lookup)).filter((i) => !type || type === 'ALL' || i.customer.type === type);
  },
  // No status tabs in live mode, so nothing to count.
  counts: async () => ({}),
  async get(id) {
    const invoice = await apiRequest(`/admin/invoices/${id}`);
    const notes = await apiRequest(`/admin/credit-notes${toQuery({ orderId: invoice.orderId, pageSize: 100 })}`);
    return fromDetail(invoice, notes.items);
  },
  async summary() {
    const from = new Date(Date.now() - 30 * 86_400_000).toISOString();
    const [total, recent, paid] = await Promise.all([countOf('/admin/invoices'), countOf('/admin/invoices', { from }), summaryOf('invoices')]);
    return { total, recent, draft: null, outstanding: null, overdue: null, overdueValue: null, paidValue: paid?.paidValue ?? null, vatCollected: paid?.vatOnPaid ?? null };
  },
  quote: notYet('Manual invoice'),
  saveDraft: notYet('Manual invoice'),
  issue: notYet('Manual invoice'),
  issueMany: notYet('Manual invoice'),
  recordPayment: notYet('Recording invoice payments'),
  void: notYet('Voiding invoices'),
  parties: notYet('Manual invoice'),
  products: notYet('Manual invoice'),
  /** Emails it again to the account's owners and whoever placed the order. */
  send: (id) => apiRequest(`/admin/invoices/${id}/resend`, { method: 'POST' }),
  pdf: (id) => apiDownload(`/admin/invoices/${id}/pdf`),
  exportCsv: (period) => apiDownload(`/admin/invoices/export${toQuery(period)}`),
};

/** Invoices: backend Phase 6, live (docs/api/invoices.md). */
export const invoicesService = defineService({ module: 'Invoices', phase: 'Phase 6', mock, live });
