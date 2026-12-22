import { createCollection } from '@/lib/mock/collection';
import { commerceProducts, invoices as seed, parties } from '@/lib/mock/commerce';
import { delay } from '@/lib/mock/delay';
import { addMoney, fromPennies, MOCK_NOW, mockId, mulMoney, pennies, ref, sumMoney, vatOf } from '@/lib/mock/seed';

import { defineService } from './service';

/** UK VAT invoice statuses (designs 153–156). Separate from the order's payment status. */
export const INVOICE_STATUSES = ['DRAFT', 'ISSUED', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'UNPAID', 'CREDITED', 'VOID'];
export const VOID_REASONS = ['Issued in error', 'Duplicate invoice', 'Order cancelled before payment', 'Wrong customer details'];

const invoices = createCollection(seed, {
  tabs: Object.fromEntries(INVOICE_STATUSES.map((s) => [s, (i) => i.status === s])),
  search: (i) => [i.number, i.orderNumber, i.customer.name, i.customer.company, i.customer.code, i.poReference].filter(Boolean).join(' '),
});
const now = () => new Date(MOCK_NOW).toISOString();
let seq = 870;

function price(lines) {
  const priced = lines.map((l) => {
    const p = commerceProducts.find((x) => x.id === l.productId);
    const unit = l.unitPriceExVat ?? p.tradePriceExVat;
    return { productId: p.id, sku: p.sku, name: p.name, brand: p.brand, unit: p.unit, quantity: l.quantity, unitPriceExVat: unit, regularUnitExVat: p.priceExVat, discountExVat: '0.00', lineTotalExVat: mulMoney(unit, l.quantity) };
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
    return invoices.update(id, (i) => ({ status: 'ISSUED', issuedAt: now(), history: [...(i.history ?? []), { label: 'Invoice issued', at: now() }] }));
  },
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

export const invoicesService = defineService({ module: 'Invoices', phase: 'Phase 5', mock });
