import { creditNotes, orders, parties, staffNames } from './commerce';
import { createSeed, fromPennies, MOCK_NOW, mockId, pennies, vatOf } from './seed';

/**
 * Revenue: manual revenue entries (designs 132–135) and a daily revenue series for the
 * reports (136–142). The series is sample data (24 months) until the reporting API exists;
 * screens mark it as such. Amounts are decimal strings; pennies are used only here.
 */
const s = createSeed(20261221);
const DAY = 86400000;

export const REVENUE_SOURCES = [
  { code: '4010', label: 'Trade offline invoice' },
  { code: '4020', label: 'Trade counter cash sale' },
  { code: '4030', label: 'Site survey and consultancy' },
  { code: '4040', label: 'Cable cutting and preparation' },
  { code: '4090', label: 'Other revenue' },
];
export const ENTRY_TYPES = ['MANUAL', 'LINKED_PAYMENT', 'CORRECTION', 'REVERSAL'];
export const ENTRY_STATUSES = ['DRAFT', 'PENDING_APPROVAL', 'POSTED', 'REJECTED', 'REVERSED'];
export const VAT_RATES = [
  { value: '20', label: 'Standard 20%' },
  { value: '5', label: 'Reduced 5%' },
  { value: '0', label: 'Zero-rated 0%' },
  { value: 'EXEMPT', label: 'Exempt' },
];

export function lineAmounts({ amount, vatRate, inclusive }) {
  const rate = vatRate === 'EXEMPT' ? 0 : Number(vatRate);
  const p = pennies(amount || 0);
  const net = inclusive ? Math.round((p * 100) / (100 + rate)) : p;
  const vat = inclusive ? p - net : Math.round((net * rate) / 100);
  return { net: fromPennies(net), vat: fromPennies(vat), gross: fromPennies(net + vat) };
}

const pickParty = (type) => s.pick(parties.filter((p) => p.type === type));

export const revenueEntries = Array.from({ length: 36 }, (_, i) => {
  const customerType = s.weighted([['TRADE', 6], ['REGULAR', 3], ['GUEST', 0.5], ['OTHER', 0.6]]);
  const party = customerType === 'OTHER' ? null : pickParty(customerType);
  const source = s.pick(REVENUE_SOURCES);
  const lineCount = s.int(1, 3);
  const lines = Array.from({ length: lineCount }, () => {
    const net = fromPennies(s.int(40, 900) * 100 + s.pick([0, 50]));
    const vatRate = s.weighted([['20', 9], ['0', 1]]);
    return { description: s.pick(['Offline cable order', 'Consumer units (counter sale)', 'Site survey fee', 'Cable cutting service', 'Emergency call-out stock']), vatRate, net, vat: vatOf(net, Number(vatRate)), gross: fromPennies(pennies(net) + pennies(vatOf(net, Number(vatRate)))) };
  });
  const net = fromPennies(lines.reduce((n, l) => n + pennies(l.net), 0));
  const vat = fromPennies(lines.reduce((n, l) => n + pennies(l.vat), 0));
  const gross = fromPennies(pennies(net) + pennies(vat));
  const status = s.weighted([['POSTED', 14], ['PENDING_APPROVAL', 3], ['DRAFT', 3], ['REJECTED', 1], ['REVERSED', 0.8]]);
  const verified = status === 'POSTED' ? s.weighted([['VERIFIED', 9], ['UNVERIFIED', 1]]) : 'UNVERIFIED';
  const createdAt = s.isoAgo(s.int(2, 60 * 24));
  return {
    id: mockId('0301', i + 1),
    reference: `REV-${String(486 - i).padStart(5, '0')}`,
    type: s.weighted([['MANUAL', 8], ['LINKED_PAYMENT', 2], ['CORRECTION', 0.6]]),
    customerType,
    customer: party ? { id: party.id, code: party.code, type: party.type, name: party.name, company: party.company, email: party.email } : { id: null, code: '—', type: 'OTHER', name: 'Other revenue', company: null, email: null },
    source,
    recognitionDate: createdAt,
    lines,
    net,
    vat,
    gross,
    received: verified === 'VERIFIED' ? gross : '0.00',
    paymentMethod: s.pick(['BANK_TRANSFER', 'CARD_TERMINAL', 'CASH', 'CHEQUE']),
    paymentReference: `BACS-2026${String(s.int(1001, 1231))}-${s.int(1000, 9999)}`,
    verification: verified,
    status,
    nonRevenue: false,
    createdAt,
    createdBy: s.pick(staffNames),
    approvedBy: status === 'POSTED' ? s.pick(staffNames) : null,
    notes: status === 'REJECTED' ? 'Duplicate of an online order.' : null,
    documents: s.chance(0.6) ? ['remittance-advice.pdf'] : [],
    history: [{ label: 'Entry created', at: createdAt }],
  };
});

/** Daily series for 24 months (sample). */
export const dailySeries = Array.from({ length: 730 }, (_, i) => {
  const date = new Date(MOCK_NOW - (729 - i) * DAY);
  const dow = date.getUTCDay();
  const season = 1 + 0.18 * Math.sin(((date.getUTCMonth() + 1) / 12) * Math.PI * 2);
  const growth = 0.8 + (i / 730) * 0.35;
  const weekday = dow === 0 ? 0.25 : dow === 6 ? 0.45 : 1;
  const base = 6500 * season * growth * weekday * (0.85 + s.rand() * 0.3);
  const orderCount = Math.max(1, Math.round(base / 95));
  const order = Math.round(base * 100);
  const manual = s.chance(0.35) ? s.int(150, 1800) * 100 : 0;
  const refunds = s.chance(0.3) ? Math.round(order * (0.01 + s.rand() * 0.03)) : 0;
  const net = order + manual - refunds;
  const tradeShare = 0.55 + s.rand() * 0.1;
  const guestShare = 0.04 + s.rand() * 0.02;
  return {
    date: date.toISOString().slice(0, 10),
    orders: orderCount,
    orderRevenue: fromPennies(order),
    manualRevenue: fromPennies(manual),
    refunds: fromPennies(refunds),
    netRevenue: fromPennies(net),
    vat: fromPennies(Math.round(net * 0.2)),
    cogs: fromPennies(Math.round(net * (0.66 + s.rand() * 0.04))),
    discounts: fromPennies(Math.round(order * 0.045)),
    trade: fromPennies(Math.round(net * tradeShare)),
    guest: fromPennies(Math.round(net * guestShare)),
    regular: fromPennies(net - Math.round(net * tradeShare) - Math.round(net * guestShare)),
  };
});

export { creditNotes, orders };
