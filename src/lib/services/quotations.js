import { ApiError, ApiNotAvailableError } from '@/lib/api/errors';
import { apiRequest, toQuery } from '@/lib/api/http';
import { createCollection } from '@/lib/mock/collection';
import { commerceProducts, parties, quotations as seed } from '@/lib/mock/commerce';
import { delay } from '@/lib/mock/delay';
import { addMoney, fromPennies, MOCK_NOW, mockId, mulMoney, pennies, sumMoney, vatOf } from '@/lib/mock/seed';

import { actorName, collectPages, staffNameLookup } from './live';
import { ordersService } from './orders';
import { summaryOf } from './reports';
import { defineService } from './service';

/**
 * Quotes (BBEW-Backend docs/api/quotes.md, ADR 0009). Trade accounts only. Every revision
 * is a new, immutable version; the customer accepts the whole quote, then places the order
 * from it once. A SENT or ACCEPTED quote past its date shows as EXPIRED (effectiveStatus).
 *
 * Mock-only until the backend has them: drafts (an unsent version), discount approval,
 * re-sending the email, the calculator and staff conversion to an order.
 */
export const QUOTATION_STATUSES = ['REQUESTED', 'SENT', 'REVISION_REQUESTED', 'ACCEPTED', 'DECLINED', 'CANCELLED', 'CONVERTED', 'EXPIRED'];
export const CLOSED_STATUSES = ['DECLINED', 'CANCELLED', 'CONVERTED', 'EXPIRED'];
export const QUOTATION_CANCEL_REASONS = ['Customer no longer needs it', 'Duplicate request', 'Stock not available', 'Price below margin floor', 'Other'];
/** Line discounts above this need a second person's approval (mock-only workflow). */
export const APPROVAL_DISCOUNT_LIMIT = 10;
/** Validity when staff leave the date blank (backend DEFAULT_VALIDITY_DAYS). */
export const DEFAULT_VALIDITY_DAYS = 30;

/** Which statuses each staff action may start from (backend quote.js `FROM`). */
const FROM = {
  issueVersion: ['REQUESTED', 'SENT', 'REVISION_REQUESTED'],
  cancel: ['REQUESTED', 'SENT', 'REVISION_REQUESTED', 'ACCEPTED'],
  message: ['REQUESTED', 'SENT', 'REVISION_REQUESTED', 'ACCEPTED'],
};

/** What staff may do with a quote now. @returns {{ canIssue: boolean, canCancel: boolean, canMessage: boolean, canConvert: boolean }} */
export function quotationActions(q) {
  const expired = q.effectiveStatus === 'EXPIRED';
  return {
    canIssue: FROM.issueVersion.includes(q.status) && !q.pendingApproval,
    canCancel: FROM.cancel.includes(q.status),
    canMessage: FROM.message.includes(q.status),
    canConvert: q.status === 'ACCEPTED' && !expired,
  };
}

const ACTOR = 'Eleanor Wright';
const now = () => new Date(MOCK_NOW).toISOString();
const effective = (q) => (['SENT', 'ACCEPTED'].includes(q.status) && q.validUntil && Date.parse(q.validUntil) < MOCK_NOW ? 'EXPIRED' : q.status);
const withEffective = (q) => ({ ...q, effectiveStatus: effective(q) });

const quotations = createCollection(seed, {
  tabs: {
    ...Object.fromEntries(QUOTATION_STATUSES.map((s) => [s, (q) => effective(q) === s])),
    CLOSED: (q) => CLOSED_STATUSES.includes(effective(q)),
  },
  search: (q) => [q.number, q.customer.name, q.customer.company, q.customer.code, q.projectName, ...q.lines.map((l) => `${l.sku} ${l.name}`)].filter(Boolean).join(' '),
});
const log = (label, note) => (q) => ({ activity: [...q.activity, { label, at: now(), by: ACTOR, note: note || undefined }], statusChangedAt: now() });
let seq = 419;

function refuse(code, message) {
  return new ApiError({ code, message, status: 409 });
}

/** Price quotation lines: unit price ex VAT and a discount % per line. */
function priceLines(lines, customerType) {
  return lines.map((l) => {
    const p = commerceProducts.find((x) => x.id === l.productId);
    const unit = l.unitPriceExVat || (customerType === 'TRADE' ? p.tradePriceExVat : p.priceExVat);
    const discountPercent = Number(l.discountPercent) || 0;
    const gross = mulMoney(unit, l.quantity);
    const discountExVat = fromPennies(Math.round((pennies(gross) * discountPercent) / 100));
    return {
      productId: p.id, sku: p.sku, name: p.name, imageUrl: p.imageUrl, brand: p.brand, unit: p.unit,
      quantity: l.quantity, requestedQuantity: l.requestedQuantity ?? l.quantity,
      regularUnitExVat: customerType === 'TRADE' ? p.tradePriceExVat : p.priceExVat, unitPriceExVat: unit, discountPercent, discountExVat,
      lineTotalExVat: fromPennies(pennies(gross) - pennies(discountExVat)),
    };
  });
}

function totals(lines, deliveryExVat) {
  const subtotalExVat = sumMoney(lines.map((l) => mulMoney(l.unitPriceExVat, l.quantity)));
  const discountExVat = sumMoney(lines.map((l) => l.discountExVat));
  const netExVat = addMoney(fromPennies(pennies(subtotalExVat) - pennies(discountExVat)), deliveryExVat);
  const vatAmount = vatOf(netExVat);
  return { subtotalExVat, discountExVat, deliveryExVat, netExVat, vatAmount, totalIncVat: addMoney(netExVat, vatAmount) };
}

const defaultValidUntil = () => new Date(MOCK_NOW + DEFAULT_VALIDITY_DAYS * 86_400_000).toISOString();

/** A new version on a mock quote: sent at once, or held for approval when a discount is too big. */
function issueVersion(q, { lines, deliveryExVat, validUntil, note, internalNote }, label) {
  const priced = priceLines(lines, q.customer.type);
  const t = totals(priced, deliveryExVat ?? q.deliveryExVat ?? '0.00');
  const maxDiscountPercent = Math.max(0, ...priced.map((l) => l.discountPercent));
  const body = { lines: priced, ...t, maxDiscountPercent, projectName: q.projectName };
  if (maxDiscountPercent > APPROVAL_DISCOUNT_LIMIT) {
    return { ...body, pendingApproval: true, draft: false, pendingValidUntil: validUntil || defaultValidUntil(), pendingNote: note || null, ...log('Version held for discount approval', internalNote)(q) };
  }
  const version = q.version + 1;
  const until = validUntil || defaultValidUntil();
  return {
    ...body,
    version,
    status: 'SENT',
    draft: false,
    pendingApproval: false,
    validUntil: until,
    versions: [...q.versions, { version, at: now(), by: ACTOR, note: note || null, internalNote: internalNote || null, validUntil: until, totalIncVat: t.totalIncVat }],
    ...log(label ?? `Version ${version} sent`, note || internalNote)(q),
  };
}

const mock = {
  /** What this mode supports beyond the API's actions. */
  features: { percentDiscounts: true, drafts: true },
  list: async (query) => (await quotations.list(query)).map(withEffective),
  counts: (query) => quotations.counts(query),
  get: async (id) => withEffective(await quotations.get(id)),

  async summary() {
    await delay(240);
    const all = quotations.items.map(withEffective);
    const count = (s) => all.filter((q) => q.effectiveStatus === s).length;
    const soon = MOCK_NOW + 7 * 86_400_000;
    const sent = all.filter((q) => q.version > 0).length;
    return {
      total: all.length,
      ...Object.fromEntries(QUOTATION_STATUSES.map((s) => [s.toLowerCase(), count(s)])),
      drafts: all.filter((q) => q.draft).length,
      pendingApproval: all.filter((q) => q.pendingApproval).length,
      totalValue: sumMoney(all.filter((q) => q.version > 0).map((q) => q.totalIncVat)),
      averageValue: sent ? fromPennies(Math.round(pennies(sumMoney(all.filter((q) => q.version > 0).map((q) => q.totalIncVat))) / sent)) : '0.00',
      expiringSoon: all.filter((q) => q.effectiveStatus === 'SENT' && Date.parse(q.validUntil) <= soon).length,
      funnel: { requests: all.length, sent, accepted: count('ACCEPTED') + count('CONVERTED'), converted: count('CONVERTED') },
    };
  },

  /** Line totals for the editor (design 96). */
  async price({ customerType, lines, deliveryExVat = '0.00' }) {
    await delay(100);
    const priced = priceLines(lines, customerType);
    return { lines: priced, ...totals(priced, deliveryExVat), needsApproval: priced.some((l) => l.discountPercent > APPROVAL_DISCOUNT_LIMIT) };
  },

  /** Discount calculator (design 157): catalogue subtotal and discount % → net, VAT, gross. */
  async calculate({ subtotalExVat, discountPercent }) {
    await delay(60);
    const gross = pennies(subtotalExVat || 0);
    const net = gross - Math.round((gross * (Number(discountPercent) || 0)) / 100);
    const vat = Math.round(net * 0.2);
    return { netExVat: fromPennies(net), discountExVat: fromPennies(gross - net), vatAmount: fromPennies(vat), totalIncVat: fromPennies(net + vat) };
  },

  /** Start a quote for a Trade account (staff), as the customer would request one. */
  async start({ accountId, lines, note, projectName }) {
    const party = parties.find((p) => p.id === accountId);
    if (party?.type !== 'TRADE') throw refuse('TRADE_ACCOUNT_REQUIRED', 'Quotes are available to approved, active Trade accounts only.');
    seq += 1;
    const priced = priceLines(lines, party.type);
    return quotations.create({
      id: mockId('0107', 500 + seq),
      number: `Q-${String(seq).padStart(6, '0')}`,
      version: 0,
      customer: { id: party.id, code: party.code, type: party.type, name: party.name, company: party.company, email: party.email, phone: party.phone, accountType: 'TRADE' },
      status: 'REQUESTED',
      draft: false,
      pendingApproval: false,
      projectName: projectName || null,
      requestMessage: note || null,
      requestItems: priced.map((l) => ({ productId: l.productId, sku: l.sku, name: l.name, quantity: l.quantity, note: null })),
      lines: priced,
      ...totals(priced, '0.00'),
      maxDiscountPercent: 0,
      validUntil: null,
      createdAt: now(),
      statusChangedAt: now(),
      owner: ACTOR,
      convertedOrderNumber: null,
      convertedOrderId: null,
      revisionNote: null,
      cancelReason: null,
      versions: [],
      messages: [],
      activity: [{ label: 'Quote started by staff', at: now(), by: ACTOR, note: note || undefined }],
    });
  },

  /** Save prices without sending (mock-only: the API has no drafts). */
  async saveDraft({ id, lines, deliveryExVat = '0.00', projectName }) {
    const q = await quotations.get(id);
    const priced = priceLines(lines, q.customer.type);
    return withEffective(
      await quotations.update(id, (x) => ({ lines: priced, ...totals(priced, deliveryExVat), projectName: projectName || x.projectName, draft: true, maxDiscountPercent: Math.max(0, ...priced.map((l) => l.discountPercent)), ...log('Draft saved')(x) })),
    );
  },

  /** Issue a version: the customer is emailed the prices (design 96 "Send to customer"). */
  async issue(id, input) {
    const q = await quotations.get(id);
    if (!quotationActions(withEffective(q)).canIssue) throw refuse('QUOTE_STATE', 'A new version cannot be sent in this status.');
    return withEffective(await quotations.update(id, (x) => issueVersion(x, input)));
  },

  /** New version with changed prices (design 159). Earlier versions stay readable. */
  async revise(id, { lines, reason, validUntil, deliveryExVat }) {
    return mock.issue(id, { lines, validUntil, deliveryExVat, internalNote: reason });
  },

  /** Same prices, new date: a new version (the API has no separate extend). */
  async extend(id, validUntil) {
    const q = await quotations.get(id);
    return mock.issue(id, { lines: q.lines, deliveryExVat: q.deliveryExVat, validUntil, internalNote: 'Validity extended' });
  },

  async approve(id, { validUntil, note }) {
    const q = await quotations.get(id);
    if (!q.pendingApproval) throw refuse('QUOTE_STATE', 'Nothing is waiting for approval.');
    return withEffective(
      await quotations.update(id, (x) => {
        const version = x.version + 1;
        const until = validUntil || x.pendingValidUntil || defaultValidUntil();
        return {
          version,
          status: 'SENT',
          pendingApproval: false,
          validUntil: until,
          versions: [...x.versions, { version, at: now(), by: ACTOR, note: x.pendingNote, internalNote: note || 'Discount approved', validUntil: until, totalIncVat: x.totalIncVat }],
          ...log(`Discount approved · version ${version} sent`, note)(x),
        };
      }),
    );
  },
  async rejectApproval(id, reason, note) {
    return withEffective(await quotations.update(id, (x) => ({ pendingApproval: false, draft: true, ...log(`Discount not approved: ${reason}`, note)(x) })));
  },

  async cancel(id, reason) {
    const q = await quotations.get(id);
    if (!quotationActions(withEffective(q)).canCancel) throw refuse('QUOTE_STATE', 'This quote can no longer be cancelled.');
    return withEffective(await quotations.update(id, (x) => ({ status: 'CANCELLED', cancelReason: reason, pendingApproval: false, ...log('Quote cancelled', reason)(x) })));
  },

  async message(id, body) {
    return withEffective(await quotations.update(id, (x) => ({ messages: [...x.messages, { id: mockId('0110', 900 + x.messages.length), from: 'STAFF', author: ACTOR, body, at: now() }] })));
  },

  /** Email the current version again (mock-only). */
  async send(id, { to, message }) {
    return withEffective(await quotations.update(id, (q) => ({ sentTo: to, ...log(`Emailed to ${to}`, message)(q) })));
  },

  /** Staff conversion to an order (design 160, mock-only: on the API the customer orders from an accepted quote). */
  async convert(id, { paymentMethod = 'TRADE_INVOICE', note } = {}) {
    const q = withEffective(await quotations.get(id));
    if (q.convertedOrderNumber) throw refuse('QUOTE_ALREADY_ORDERED', `Already ordered as #${q.convertedOrderNumber}.`);
    if (!quotationActions(q).canConvert) throw refuse('QUOTE_STATE', 'Only an accepted, unexpired quote can become an order.');
    const order = await ordersService.create({
      customerId: q.customer.id,
      lines: q.lines.map((l) => ({ productId: l.productId, quantity: l.quantity })),
      deliveryMethod: 'DELIVERY', carrier: 'DPD UK', deliveryExVat: q.deliveryExVat,
      paymentMethod, discountPercent: 0,
      poReference: q.number, note: note || `Ordered from ${q.number} v${q.version}`,
    });
    await quotations.update(id, (x) => ({ status: 'CONVERTED', convertedOrderNumber: order.orderNumber, convertedOrderId: order.id, ...log(`Ordered as #${order.orderNumber}`)(x) }));
    return order;
  },

  /** Trade accounts that can have quotes. */
  async parties() {
    await delay(120);
    return structuredClone(parties.filter((p) => p.type === 'TRADE'));
  },
  products: (q) => ordersService.products(q),
};

// ------------------------------------------------------------------------------- Live

const notYet = (module) => async () => {
  throw new ApiNotAvailableError({ module, phase: 'Phase 5 follow-up' });
};

/** A list row from the API, in the screens' shape. Lines arrive only on the detail. */
function fromSummary(q) {
  return {
    id: q.id,
    number: q.reference,
    version: q.currentVersionNumber,
    status: q.status,
    effectiveStatus: q.effectiveStatus,
    customer: { id: q.accountId, name: q.accountName, company: null, code: null, type: 'TRADE', accountType: 'TRADE' },
    validUntil: q.validUntil,
    subtotalExVat: q.subtotalNet,
    totalIncVat: q.totalGross,
    lines: null,
    lineCount: q.requestedLineCount,
    owner: null,
    projectName: null,
    convertedOrderId: q.orderId,
    convertedOrderNumber: null,
    createdAt: q.createdAt,
    statusChangedAt: q.statusChangedAt,
    draft: false,
    pendingApproval: false,
  };
}

const HISTORY_LABELS = { REQUESTED: 'Quote requested', SENT: 'Version sent', REVISION_REQUESTED: 'Revision requested', ACCEPTED: 'Quote accepted', DECLINED: 'Quote declined', CANCELLED: 'Quote cancelled', CONVERTED: 'Ordered from the quote' };

/** A quote detail from the API, in the screens' shape. */
function fromDetail(q, names) {
  const current = q.versions[0] ?? null;
  const requested = Object.fromEntries(q.requestItems.map((i) => [i.productId, i.quantity]));
  const customerName = q.account?.name ?? 'Customer';
  const lines = current
    ? current.items.map((i) => ({
        lineNumber: i.lineNumber,
        productId: i.productId,
        sku: i.sku,
        name: i.name,
        quantity: i.quantity,
        requestedQuantity: requested[i.productId] ?? i.quantity,
        regularUnitExVat: i.listUnitPrice,
        unitPriceExVat: i.unitPrice,
        discountPercent: null,
        lineTotalExVat: i.lineNet,
        note: i.note,
      }))
    : q.requestItems.map((i, index) => ({
        lineNumber: index + 1,
        productId: i.productId,
        sku: i.sku,
        name: i.name,
        quantity: i.quantity,
        requestedQuantity: i.quantity,
        regularUnitExVat: null,
        unitPriceExVat: null,
        discountPercent: null,
        lineTotalExVat: null,
        note: i.note,
      }));
  const revision = [...q.history].reverse().find((h) => h.toStatus === 'REVISION_REQUESTED');
  const cancelled = [...q.history].reverse().find((h) => h.toStatus === 'CANCELLED');
  return {
    ...fromSummary({ ...q, accountName: customerName, subtotalNet: current?.subtotalNet ?? null, totalGross: current?.totalGross ?? null, requestedLineCount: q.requestItems.length }),
    customer: { id: q.accountId, name: customerName, company: null, code: null, type: 'TRADE', accountType: q.account?.accountType ?? 'TRADE', email: null },
    requestMessage: q.customerNote,
    requestItems: q.requestItems,
    lines,
    lineCount: lines.length,
    subtotalExVat: current?.subtotalNet ?? null,
    discountExVat: null,
    deliveryExVat: current?.deliveryCharge ?? null,
    vatAmount: current?.totalVat ?? null,
    totalIncVat: current?.totalGross ?? null,
    maxDiscountPercent: null,
    owner: current ? (names.get(current.createdById) ?? 'Staff member') : null,
    customerNoteOnVersion: current?.note ?? null,
    versions: [...q.versions].reverse().map((v) => ({
      version: v.versionNumber,
      at: v.createdAt,
      by: names.get(v.createdById) ?? 'Staff member',
      note: v.note,
      internalNote: v.internalNote,
      validUntil: v.validUntil,
      deliveryExVat: v.deliveryCharge,
      totalIncVat: v.totalGross,
      items: v.items,
    })),
    messages: q.messages.map((m) => ({ id: m.id, from: m.authorType === 'CUSTOMER' ? 'CUSTOMER' : 'STAFF', author: m.authorType === 'CUSTOMER' ? customerName : (names.get(m.authorUserId) ?? 'BBEW'), body: m.body, at: m.createdAt })),
    activity: q.history.map((h) => ({
      label: h.toStatus === 'SENT' && h.versionNumber ? `Version ${h.versionNumber} sent` : (HISTORY_LABELS[h.toStatus] ?? h.toStatus),
      at: h.createdAt,
      by: actorName(names, h, customerName),
      note: h.note ?? undefined,
    })),
    acceptance: q.acceptance,
    revisionNote: q.status === 'REVISION_REQUESTED' ? (revision?.note ?? null) : null,
    cancelReason: q.status === 'CANCELLED' ? (cancelled?.note ?? null) : null,
    convertedOrderId: q.orderId,
    canAccept: q.canAccept,
    canCheckout: q.canCheckout,
  };
}

const detail = async (promise) => fromDetail(await promise, await staffNameLookup());

/** Tabs filter on the effective status, which the API cannot filter on: rows are filtered here. */
function tabFilter(tab) {
  if (!tab || tab === 'ALL') return () => true;
  if (tab === 'CLOSED') return (q) => CLOSED_STATUSES.includes(q.effectiveStatus);
  return (q) => q.effectiveStatus === tab;
}
const matches = (q, needle) => !needle || [q.number, q.customer.name].filter(Boolean).join(' ').toLowerCase().includes(needle);

/** Items for POST …/versions: unit prices as typed (up to 4 dp). Percent discounts are mock-only. */
function versionItems(lines) {
  if (lines.some((l) => Number(l.discountPercent) > 0)) {
    throw new ApiError({ code: 'VALIDATION_ERROR', message: 'Percentage discounts are not available yet: enter the quoted unit price instead.', status: 400, details: [] });
  }
  return lines.map((l) => ({ productId: l.productId, quantity: Number(l.quantity), unitPrice: String(l.unitPriceExVat), ...(l.note ? { note: l.note } : {}) }));
}

const versionBody = ({ lines, validUntil, deliveryExVat, note, internalNote }) => ({
  items: versionItems(lines),
  ...(validUntil ? { validUntil } : {}),
  ...(deliveryExVat ? { deliveryCharge: deliveryExVat } : {}),
  ...(note ? { note } : {}),
  ...(internalNote ? { internalNote } : {}),
});

const live = {
  /** The API takes quoted unit prices only, so the editor hides the discount % column. */
  features: { percentDiscounts: false, drafts: false },
  async list({ tab, q, filters = {} } = {}) {
    const needle = q?.trim().toLowerCase();
    const rows = await collectPages('/admin/quotes', { accountId: filters.accountId });
    return rows.map(fromSummary).filter(tabFilter(tab)).filter((r) => matches(r, needle));
  },
  async counts({ q, filters = {} } = {}) {
    const rows = await live.list({ q, filters });
    return Object.fromEntries([['ALL', rows.length], ...[...QUOTATION_STATUSES, 'CLOSED'].map((t) => [t, rows.filter(tabFilter(t)).length])]);
  },
  get: (id) => detail(apiRequest(`/admin/quotes/${id}`)),

  /** Counts from the list; values from the summary (money is never added up here). */
  async summary() {
    const [list, values] = await Promise.all([collectPages('/admin/quotes'), summaryOf('quotes')]);
    const rows = list.map(fromSummary);
    const count = (s) => rows.filter((r) => r.effectiveStatus === s).length;
    const sent = rows.filter((r) => r.version > 0).length;
    return {
      total: rows.length,
      ...Object.fromEntries(QUOTATION_STATUSES.map((s) => [s.toLowerCase(), count(s)])),
      drafts: null,
      pendingApproval: null,
      totalValue: values?.totalValue ?? null,
      averageValue: values?.averageValue ?? null,
      expiringSoon: rows.filter((r) => r.effectiveStatus === 'SENT' && r.validUntil && Date.parse(r.validUntil) <= Date.now() + 7 * 86_400_000).length,
      funnel: { requests: rows.length, sent, accepted: count('ACCEPTED') + count('CONVERTED'), converted: count('CONVERTED') },
    };
  },

  /**
   * The account's own prices for the editor's hints, from the pricing preview. Quote totals
   * are worked out by the API when the version is sent, so none are shown before.
   */
  async price({ accountId, lines }) {
    if (!accountId || lines.length === 0) return { lines: [], needsApproval: false };
    const preview = await apiRequest('/admin/pricing/preview', { method: 'POST', body: { accountId, lines: lines.map((l) => ({ productId: l.productId, quantity: Number(l.quantity) || 1 })) } });
    return {
      lines: preview.lines.map((l) => ({ productId: l.productId, regularUnitExVat: l.unitPrice?.net ?? l.unitPrice, lineTotalExVat: null })),
      needsApproval: false,
    };
  },
  calculate: notYet('Quote calculator'),

  async start({ accountId, lines, note }) {
    return detail(apiRequest('/admin/quotes', { method: 'POST', body: { accountId, ...(note ? { note } : {}), items: lines.map((l) => ({ productId: l.productId, quantity: Number(l.quantity) })) } }));
  },
  saveDraft: notYet('Quote drafts'),
  issue: (id, input) => detail(apiRequest(`/admin/quotes/${id}/versions`, { method: 'POST', body: versionBody(input) })),
  revise: (id, { lines, reason, validUntil, deliveryExVat }) => live.issue(id, { lines, validUntil, deliveryExVat, internalNote: reason }),
  async extend(id, validUntil) {
    const q = await live.get(id);
    return live.issue(id, { lines: q.lines, deliveryExVat: q.deliveryExVat, validUntil, internalNote: 'Validity extended' });
  },
  approve: notYet('Quote discount approval'),
  rejectApproval: notYet('Quote discount approval'),
  cancel: (id, reason) => detail(apiRequest(`/admin/quotes/${id}/cancel`, { method: 'POST', body: { reason } })),
  message: (id, body) => detail(apiRequest(`/admin/quotes/${id}/messages`, { method: 'POST', body: { body } })),
  send: notYet('Quote emails'),
  convert: notYet('Staff quote conversion'),

  /** Approved, active Trade accounts (quotes are for them only). */
  async parties() {
    const { data } = await apiRequest(`/admin/customer-accounts${toQuery({ accountType: 'TRADE', tradeApplicationStatus: 'APPROVED', accountStatus: 'ACTIVE', limit: 100 })}`, { withMeta: true });
    return (data ?? []).map((a) => ({ id: a.id, type: 'TRADE', name: a.name, company: a.company?.tradingName ?? a.company?.legalName ?? null, code: null, email: null }));
  },
  /** Published catalogue products for the line picker (first 100; a search picker is a follow-up). */
  async products(q = '') {
    const { data } = await apiRequest(`/admin/catalogue/products${toQuery({ q: q || undefined, status: 'PUBLISHED', limit: 100 })}`, { withMeta: true });
    return (data ?? []).map((p) => ({ id: p.id, sku: p.sku, name: p.name, brand: p.brand?.name ?? p.brandName ?? null, unit: p.sellingUnit ?? null, priceExVat: null, tradePriceExVat: null }));
  },
};

/** Quotes module: backend Phase 5, live (docs/api/quotes.md). */
export const quotationsService = defineService({ module: 'Quotes', phase: 'Phase 5', mock, live });
