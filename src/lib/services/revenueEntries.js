import { createCollection } from '@/lib/mock/collection';
import { parties } from '@/lib/mock/commerce';
import { delay } from '@/lib/mock/delay';
import { ENTRY_STATUSES, lineAmounts, REVENUE_SOURCES, revenueEntries as seed } from '@/lib/mock/revenue';
import { fromPennies, MOCK_NOW, mockId, pennies, sumMoney } from '@/lib/mock/seed';

import { defineService } from './service';

export { ENTRY_STATUSES, ENTRY_TYPES, REVENUE_SOURCES, VAT_RATES } from '@/lib/mock/revenue';
const ACTOR = 'Eleanor Wright';
const now = () => new Date(MOCK_NOW).toISOString();

const entries = createCollection(seed, {
  tabs: {
    ...Object.fromEntries(ENTRY_STATUSES.map((s) => [s, (e) => e.status === s])),
    UNVERIFIED: (e) => e.status === 'POSTED' && e.verification !== 'VERIFIED',
  },
  search: (e) => [e.reference, e.customer.name, e.customer.company, e.customer.code, e.paymentReference, e.source.label, ...e.lines.map((l) => l.description)].filter(Boolean).join(' '),
});
let seq = 487;

function build({ customerId, customerType, sourceCode, recognitionDate, inclusive, lines, paymentMethod, paymentReference, nonRevenue, notes }) {
  const party = parties.find((p) => p.id === customerId);
  const priced = lines.map((l) => ({ description: l.description, vatRate: l.vatRate, ...lineAmounts({ amount: l.amount, vatRate: l.vatRate, inclusive }) }));
  const net = sumMoney(priced.map((l) => l.net));
  const vat = sumMoney(priced.map((l) => l.vat));
  return {
    customerType,
    customer: party ? { id: party.id, code: party.code, type: party.type, name: party.name, company: party.company, email: party.email } : { id: null, code: '—', type: 'OTHER', name: 'Other revenue', company: null, email: null },
    source: REVENUE_SOURCES.find((s) => s.code === sourceCode) ?? REVENUE_SOURCES.at(-1),
    recognitionDate: recognitionDate ? new Date(recognitionDate).toISOString() : now(),
    lines: priced,
    net,
    vat,
    gross: fromPennies(pennies(net) + pennies(vat)),
    paymentMethod,
    paymentReference: paymentReference || null,
    nonRevenue: Boolean(nonRevenue),
    notes: notes || null,
  };
}

const mock = {
  list: (query) => entries.list(query),
  counts: (query) => entries.counts(query),
  async get(id) {
    const e = await entries.get(id);
    return { ...e, outstanding: fromPennies(Math.max(0, pennies(e.gross) - pennies(e.received))) };
  },
  async summary() {
    await delay(240);
    const posted = entries.items.filter((e) => e.status === 'POSTED' && !e.nonRevenue);
    const within = (days) => posted.filter((e) => MOCK_NOW - Date.parse(e.recognitionDate) < days * 86400000);
    const month = within(30);
    const by = (type) => sumMoney(month.filter((e) => e.customerType === type).map((e) => e.net));
    return {
      total: entries.items.length,
      today: sumMoney(within(1).map((e) => e.net)),
      month: sumMoney(month.map((e) => e.net)),
      year: sumMoney(within(365).map((e) => e.net)),
      pending: entries.items.filter((e) => e.status === 'PENDING_APPROVAL').length,
      posted: posted.length,
      drafts: entries.items.filter((e) => e.status === 'DRAFT').length,
      excluded: entries.items.filter((e) => ['REJECTED', 'REVERSED'].includes(e.status)).length,
      verified: entries.items.filter((e) => e.verification === 'VERIFIED').length,
      regular: by('REGULAR'),
      trade: by('TRADE'),
      guest: by('GUEST'),
      other: by('OTHER'),
    };
  },
  /** Line totals for the entry form; VAT rate is chosen per line, never inferred. */
  async price({ lines, inclusive }) {
    await delay(60);
    const priced = lines.map((l) => ({ ...l, ...lineAmounts({ amount: l.amount, vatRate: l.vatRate, inclusive }) }));
    const net = sumMoney(priced.map((l) => l.net));
    const vat = sumMoney(priced.map((l) => l.vat));
    return { lines: priced, net, vat, gross: fromPennies(pennies(net) + pennies(vat)) };
  },
  /** Duplicate check against order and payment references (design 133). */
  async duplicateCheck(reference) {
    await delay(200);
    const hit = reference && entries.items.find((e) => e.paymentReference === reference);
    return hit ? { clear: false, match: hit.reference } : { clear: true };
  },
  async save(input, { submit = false } = {}) {
    const body = build(input);
    if (input.id) return entries.update(input.id, (e) => ({ ...body, status: submit ? 'PENDING_APPROVAL' : e.status, history: [...e.history, { label: submit ? 'Submitted for approval' : 'Draft updated', at: now(), by: ACTOR }] }));
    seq += 1;
    return entries.create({
      id: mockId('0301', 500 + seq), reference: `REV-${String(seq).padStart(5, '0')}`, type: input.type ?? 'MANUAL', ...body,
      received: '0.00', verification: 'UNVERIFIED', status: submit ? 'PENDING_APPROVAL' : 'DRAFT',
      createdAt: now(), createdBy: ACTOR, approvedBy: null, documents: [], history: [{ label: submit ? 'Created and submitted for approval' : 'Draft created', at: now(), by: ACTOR }],
    });
  },
  async approve(id, note) {
    return entries.update(id, (e) => ({ status: 'POSTED', approvedBy: ACTOR, history: [...e.history, { label: 'Approved and posted', at: now(), by: ACTOR, note }] }));
  },
  async reject(id, reason, note) {
    return entries.update(id, (e) => ({ status: 'REJECTED', notes: [reason, note].filter(Boolean).join(' · '), history: [...e.history, { label: `Rejected: ${reason}`, at: now(), by: ACTOR, note }] }));
  },
  async verify(id, note) {
    return entries.update(id, (e) => ({ verification: 'VERIFIED', received: e.gross, history: [...e.history, { label: 'Payment verified', at: now(), by: ACTOR, note }] }));
  },
  /** Posted entries are never edited: a reversal posts a matching negative entry. */
  async reverse(id, reason) {
    const original = await entries.get(id);
    await entries.update(id, (e) => ({ status: 'REVERSED', history: [...e.history, { label: `Reversed: ${reason}`, at: now(), by: ACTOR }] }));
    seq += 1;
    const negate = (v) => fromPennies(-pennies(v));
    return entries.create({
      ...original, id: mockId('0301', 500 + seq), reference: `REV-${String(seq).padStart(5, '0')}`, type: 'REVERSAL', status: 'POSTED',
      lines: original.lines.map((l) => ({ ...l, net: negate(l.net), vat: negate(l.vat), gross: negate(l.gross) })),
      net: negate(original.net), vat: negate(original.vat), gross: negate(original.gross), received: '0.00',
      notes: `Reversal of ${original.reference}: ${reason}`, createdAt: now(), createdBy: ACTOR, history: [{ label: `Reversal of ${original.reference}`, at: now(), by: ACTOR }],
    });
  },
  async parties(type) {
    await delay(120);
    return structuredClone(parties.filter((p) => p.type === type));
  },
};

export const revenueEntriesService = defineService({ module: 'Revenue entries', phase: 'Phase 7', mock });
