/**
 * Sample commerce data for modules the backend hasn't built (orders, guests, quotations,
 * baskets, invoices, payments, returns, refunds, credit notes). One generator so the
 * records link up: an order has its invoice and payment, a return has its refund and
 * credit note, a converted quotation has its order.
 *
 * Shapes are PROVISIONAL (BBEW_BACKEND_CONTEXT.md §5.7–5.12): independent status fields,
 * money as decimal strings, VAT kept separate. Deterministic (seeded, fixed dates).
 */
import { catalogueSeed, productSamples } from './catalogue';
import { collectionStores } from './collectionStores';
import { customers as accounts, staff } from './data';
import { addMoney, createSeed, fromPennies, mockId, mulMoney, pennies, ref, sumMoney, vatOf } from './seed';

const s = createSeed(20261219);

// ------------------------------------------------------------------------------ Parties

const GUEST_FIRST = ['Hannah', 'Daniel', 'Chloe', 'Samuel', 'Megan', 'Joshua', 'Bethany', 'Ryan', 'Laura', 'Callum', 'Jessica', 'Nathan', 'Rebecca', 'Adam', 'Natalie', 'Luke', 'Holly', 'Kieran', 'Zara', 'Ethan', 'Imogen', 'Owen', 'Poppy', 'Liam'];
const GUEST_LAST = ['Brooks', 'Fletcher', 'Ward', 'Bennett', 'Collins', 'Murphy', 'Spencer', 'Hayes', 'Russell', 'Barker', 'Wood', 'Mason', 'Chapman', 'Ellis', 'Gibson', 'Holmes'];
const TOWNS = [
  ['Birmingham', 'B3 2DL'], ['Manchester', 'M4 6WX'], ['Leeds', 'LS10 1JF'], ['Sheffield', 'S9 1XU'], ['Bristol', 'BS2 0QS'],
  ['Nottingham', 'NG7 2RU'], ['Coventry', 'CV1 5FB'], ['Leicester', 'LE1 3BH'], ['Wolverhampton', 'WV1 1TS'], ['Derby', 'DE1 2PL'],
];
const STREETS = ['Aston Cross Business Park', 'Trafford Park Road', 'Kirkstall Road', 'Attercliffe Road', 'Feeder Road', 'Lenton Lane', 'Far Gosford Street', 'Belgrave Gate'];

function addressFor(n) {
  const [town, postcode] = TOWNS[n % TOWNS.length];
  return { line1: `${s.int(1, 240)} ${STREETS[n % STREETS.length]}`, line2: s.chance(0.3) ? `Unit ${s.int(1, 40)}` : null, town, postcode, country: 'United Kingdom' };
}
const phoneFor = () => `07${s.int(100, 999)} ${s.int(100000, 999999)}`;

/** Account numbers for every sample account (the accounts API has none; open question 29). */
export const accountCodes = new Map(
  ['TRADE', 'RETAIL'].flatMap((type) =>
    accounts.filter((a) => a.accountType === type).map((a, i) => [a.id, type === 'TRADE' ? `TRD-${4011 + i * 4}` : `CUS-${8810 + i * 3}`]),
  ),
);

const tradeParties = accounts
  .filter((a) => a.accountType === 'TRADE')
  .map((a, i) => {
    const contact = a.members[0];
    return {
      id: a.id,
      code: accountCodes.get(a.id),
      type: 'TRADE',
      name: `${contact.firstName} ${contact.lastName}`,
      company: a.company?.legalName ?? a.name,
      email: contact.email,
      phone: phoneFor(),
      vatNumber: a.company?.vatNumber ?? null,
      accountDiscountPercent: [0, 2.5, 5, 7.5][i % 4],
      address: addressFor(i),
    };
  });

const regularParties = accounts
  .filter((a) => a.accountType === 'RETAIL')
  .slice(0, 14)
  .map((a, i) => {
    const contact = a.members[0];
    return {
      id: a.id,
      code: accountCodes.get(a.id),
      type: 'REGULAR',
      name: `${contact.firstName} ${contact.lastName}`,
      company: null,
      email: contact.email,
      phone: phoneFor(),
      vatNumber: null,
      accountDiscountPercent: 0,
      address: addressFor(i + 3),
    };
  });

/** Guest checkouts: people who bought without an account. */
export const guests = Array.from({ length: 24 }, (_, i) => {
  const firstName = GUEST_FIRST[i];
  const lastName = GUEST_LAST[(i * 5) % GUEST_LAST.length];
  return {
    id: mockId('0101', i + 1),
    code: `GST-${10420 + i * 7}`,
    type: 'GUEST',
    name: `${firstName} ${lastName}`,
    firstName,
    lastName,
    company: s.chance(0.2) ? `${lastName} Electrical Services` : null,
    email: `${firstName}.${lastName}${i}@example.co.uk`.toLowerCase(),
    phone: phoneFor(),
    vatNumber: null,
    accountDiscountPercent: 0,
    address: addressFor(i + 5),
    marketingConsent: s.chance(0.45),
    status: s.weighted([['ACTIVE', 8], ['CONVERTED', 2], ['BLOCKED', 0.6]]),
    convertedAccountCode: null,
    firstSeenAt: s.isoAgo(s.int(200, 2400)),
    notes: [],
  };
});
guests.forEach((g) => {
  if (g.status === 'CONVERTED') g.convertedAccountCode = `CUS-${9100 + s.int(1, 80)}`;
});

export const parties = [...tradeParties, ...regularParties, ...guests];
const partyRef = (p) => ({ id: p.id, code: p.code, type: p.type, name: p.name, company: p.company, email: p.email, phone: p.phone });

function choosePartyOfType(type) {
  if (type === 'TRADE') return s.pick(tradeParties);
  if (type === 'GUEST') return s.pick(guests);
  return s.pick(regularParties);
}
const chooseParty = (weights = [['TRADE', 45], ['REGULAR', 44], ['GUEST', 11]]) => choosePartyOfType(s.weighted(weights));

// ----------------------------------------------------------------------------- Products

/**
 * The sample catalogue's products (without drafts) with list and trade prices, so an
 * order line, its product page, its stock and its category are all the same product.
 */
const seedCatalogue = catalogueSeed();
const rootCategory = (categoryId) => {
  let category = seedCatalogue.categories.find((c) => c.id === categoryId);
  while (category?.parentId) category = seedCatalogue.categories.find((c) => c.id === category.parentId);
  return category;
};

export const commerceProducts = seedCatalogue.products.filter((p) => p.status !== 'DRAFT').map((p, i) => ({
  id: p.id,
  sku: p.sku,
  name: p.name,
  imageUrl: p.images[0]?.url ?? null,
  brand: seedCatalogue.brands.find((b) => b.id === p.brandId)?.name ?? null,
  category: rootCategory(p.primaryCategoryId)?.name ?? null,
  unit: p.sellingUnit,
  priceExVat: fromPennies(Math.round(pennies(productSamples[p.sku].priceIncVat) / 1.2)),
  tradePriceExVat: fromPennies(Math.round((pennies(productSamples[p.sku].priceIncVat) / 1.2) * 0.88)),
  stock: productSamples[p.sku].available,
  bin: `${'ABCDE'[i % 5]}-${String((i * 3) % 24 + 1).padStart(2, '0')}`,
}));

function makeLines(party, count, { maxQty = 24 } = {}) {
  return s.some(commerceProducts, count).map((p) => {
    const quantity = party.type === 'TRADE' ? s.int(4, maxQty * 2) : s.int(1, maxQty / 2);
    const unit = party.type === 'TRADE' ? p.tradePriceExVat : p.priceExVat;
    const discountExVat = party.accountDiscountPercent
      ? fromPennies(Math.round((pennies(unit) * quantity * party.accountDiscountPercent) / 100))
      : '0.00';
    return {
      productId: p.id,
      sku: p.sku,
      name: p.name,
      imageUrl: p.imageUrl,
      brand: p.brand,
      unit: p.unit,
      quantity,
      regularUnitExVat: p.priceExVat,
      unitPriceExVat: unit,
      discountExVat,
      lineTotalExVat: fromPennies(pennies(mulMoney(unit, quantity)) - pennies(discountExVat)),
    };
  });
}

function totalsFor(lines, deliveryExVat = '0.00') {
  const subtotalExVat = sumMoney(lines.map((l) => mulMoney(l.unitPriceExVat, l.quantity)));
  const discountExVat = sumMoney(lines.map((l) => l.discountExVat));
  const netExVat = fromPennies(pennies(subtotalExVat) - pennies(discountExVat));
  const taxable = addMoney(netExVat, deliveryExVat);
  const vatAmount = vatOf(taxable);
  return { subtotalExVat, discountExVat, deliveryExVat, netExVat, vatAmount, totalIncVat: addMoney(taxable, vatAmount) };
}

// ------------------------------------------------------------------------------- Staff

export const staffNames = staff.map(({ user }) => `${user.firstName} ${user.lastName}`);
const staffName = () => s.pick(staffNames);

// ------------------------------------------------------------------------------ Orders

const CARRIERS = [
  ['DPD UK', 'Next Day', '10.00'],
  ['Royal Mail', 'Tracked 24', '6.00'],
  ['DHL Parcel UK', 'Next Day', '9.50'],
  ['Parcelforce', 'Express 48', '8.00'],
];

/**
 * How far an order has got. Each stage becomes the API's separate order status and
 * fulfilment status (BBEW-Backend orders/domain/order.js); RETURNED is a completed order
 * that later has a return.
 */
const ORDER_STAGE_WEIGHTS = [['PLACED', 10], ['CONFIRMED', 6], ['PROCESSING', 9], ['DELAYED', 2], ['DISPATCHED', 13], ['COMPLETED', 51], ['CANCELLED', 5], ['RETURNED', 4]];
const PAYMENT_METHODS = { TRADE: [['STRIPE_CARD', 4], ['TRADE_INVOICE', 5], ['BANK_TRANSFER', 1]], REGULAR: [['STRIPE_CARD', 9], ['PAYPAL', 2]], GUEST: [['STRIPE_CARD', 9], ['PAYPAL', 2]] };

const ORDER_STATUS_OF = { PLACED: 'PLACED', CONFIRMED: 'CONFIRMED', PROCESSING: 'CONFIRMED', DELAYED: 'CONFIRMED', DISPATCHED: 'CONFIRMED', COMPLETED: 'COMPLETED', RETURNED: 'COMPLETED', CANCELLED: 'CANCELLED' };

function fulfilmentStatusFor(stage, method) {
  const collection = method === 'COLLECTION';
  return {
    PLACED: 'PENDING',
    CONFIRMED: 'PENDING',
    PROCESSING: 'PROCESSING',
    DELAYED: 'DELAYED',
    DISPATCHED: collection ? 'READY_FOR_COLLECTION' : 'DISPATCHED',
    COMPLETED: collection ? 'COLLECTED' : 'DELIVERED',
    RETURNED: collection ? 'COLLECTED' : 'DELIVERED',
    CANCELLED: 'CANCELLED',
  }[stage];
}

function paymentStatusFor(stage, method) {
  if (stage === 'CANCELLED') return s.weighted([['REFUNDED', 3], ['FAILED', 1], ['VOIDED', 1]]);
  if (stage === 'RETURNED') return s.weighted([['REFUNDED', 2], ['PARTIALLY_REFUNDED', 2]]);
  if (method === 'TRADE_INVOICE') return stage === 'COMPLETED' ? s.weighted([['PAID', 3], ['INVOICED', 2], ['OVERDUE', 1]]) : 'INVOICED';
  if (stage === 'PLACED') return s.weighted([['PAID', 3], ['PENDING', 1.5], ['FAILED', 0.5]]);
  return 'PAID';
}

/**
 * The API keeps an order's payment status and refund status apart (docs/api/orders.md).
 * INVOICED and OVERDUE are mock-only: Trade orders on terms, which the API does not have.
 */
const PAYMENT_STATUS_OF = { PENDING: 'AWAITING_PAYMENT', FAILED: 'AWAITING_PAYMENT', VOIDED: 'CANCELLED', REFUNDED: 'PAID', PARTIALLY_REFUNDED: 'PAID' };
const refundStatusOf = (state) => (['REFUNDED', 'PARTIALLY_REFUNDED'].includes(state) ? state : 'NONE');
/** What happened to each order's payment (by order id), used to build its invoice and payment. */
const paymentStates = new Map();

const ORDER_COUNT = 72;
export const orders = Array.from({ length: ORDER_COUNT }, (_, i) => {
  const party = chooseParty();
  const stage = s.weighted(ORDER_STAGE_WEIGHTS);
  const status = ORDER_STATUS_OF[stage];
  const lines = makeLines(party, s.int(1, 5));
  const method = s.chance(0.15) ? 'COLLECTION' : 'DELIVERY';
  const [carrier, service, price] = s.pick(CARRIERS);
  const deliveryExVat = method === 'COLLECTION' ? '0.00' : price;
  const totals = totalsFor(lines, deliveryExVat);
  const paymentMethod = s.weighted(PAYMENT_METHODS[party.type]);
  const paymentState = paymentStatusFor(stage, paymentMethod);
  const refundStatus = refundStatusOf(paymentState);
  // Cancelled before it was paid: the payment is cancelled too, even after a failed attempt.
  const paymentStatus = stage === 'CANCELLED' && refundStatus === 'NONE' ? 'CANCELLED' : (PAYMENT_STATUS_OF[paymentState] ?? paymentState);
  paymentStates.set(mockId('0103', i + 1), paymentState);
  const placedHoursAgo = Math.round((i / ORDER_COUNT) * 60 * 24) + s.int(0, 10);
  const placedAt = s.isoAgo(placedHoursAgo);
  const fromQuotation = party.type === 'TRADE' && s.chance(0.25);
  const amountPaid = paymentStatus === 'PAID' ? totals.totalIncVat : '0.00';
  const fulfilmentStatus = fulfilmentStatusFor(stage, method);
  const released = ['DISPATCHED', 'COMPLETED', 'RETURNED'].includes(stage);
  const shipped = released && method === 'DELIVERY';
  const number = 10482 - i;
  const timeline = [{ label: 'Order placed', at: placedAt, by: party.name }];
  if (paymentStatus === 'PAID' || paymentMethod === 'TRADE_INVOICE') timeline.push({ label: 'Payment confirmed', at: s.isoAgo(placedHoursAgo - 0.05), by: paymentMethod === 'TRADE_INVOICE' ? 'Trade account terms' : 'Stripe webhook' });
  if (status !== 'PLACED' && stage !== 'CANCELLED') timeline.push({ label: 'Order confirmed', at: s.isoAgo(placedHoursAgo - 0.5), by: staffName() });
  if (['PROCESSING', 'DELAYED', 'DISPATCHED', 'COMPLETED', 'RETURNED'].includes(stage)) timeline.push({ label: 'Fulfilment: processing', at: s.isoAgo(placedHoursAgo - 1), by: staffName() });
  if (stage === 'DELAYED') timeline.push({ label: 'Fulfilment: delayed', at: s.isoAgo(Math.max(placedHoursAgo - 6, 0.5)), by: staffName(), note: s.pick(['Waiting on supplier stock for one line.', 'Carrier collection missed; rebooked for tomorrow.']) });
  if (shipped) timeline.push({ label: `Fulfilment: dispatched with ${carrier}`, at: s.isoAgo(Math.max(placedHoursAgo - 20, 1)), by: staffName() });
  if (released && method === 'COLLECTION') timeline.push({ label: 'Fulfilment: ready for collection', at: s.isoAgo(Math.max(placedHoursAgo - 20, 1)), by: staffName() });
  if (['COMPLETED', 'RETURNED'].includes(stage)) timeline.push({ label: method === 'COLLECTION' ? 'Fulfilment: collected' : 'Fulfilment: delivered', at: s.isoAgo(Math.max(placedHoursAgo - 44, 0.5)), by: staffName() });
  if (stage === 'CANCELLED') timeline.push({ label: 'Order cancelled', at: s.isoAgo(Math.max(placedHoursAgo - 3, 0.5)), by: staffName(), note: s.pick(['Customer requested cancellation', 'Duplicate order', 'Stock shortage']) });
  if (stage === 'RETURNED') timeline.push({ label: 'Return received', at: s.isoAgo(Math.max(placedHoursAgo - 120, 0.3)), by: staffName() });

  return {
    id: mockId('0103', i + 1),
    orderNumber: `BBEW-${number}`,
    channel: fromQuotation ? 'QUOTATION' : s.chance(0.12) ? 'MANUAL' : 'WEBSITE',
    quotationNumber: fromQuotation ? `Q-${String(300 + i).padStart(6, '0')}` : null,
    customer: { ...partyRef(party), accountType: party.type === 'TRADE' ? 'TRADE' : 'RETAIL' },
    placedAt,
    status,
    fulfilmentStatus,
    paymentStatus,
    refundStatus,
    paymentMethod,
    returned: stage === 'RETURNED',
    deliveryMethod: method,
    delivery: {
      carrier: method === 'DELIVERY' ? carrier : null,
      service: method === 'DELIVERY' ? service : 'Trade counter collection',
      trackingNumber: shipped ? `${s.int(1000, 9999)} ${s.int(1000, 9999)} ${s.int(1000, 9999)} ${s.int(1, 9)}` : null,
      parcels: s.int(1, 3),
      estimatedAt: stage === 'DISPATCHED' ? s.isoAhead(s.int(4, 30)) : null,
      address: { name: party.company ?? party.name, ...party.address },
    },
    poReference: party.type === 'TRADE' && s.chance(0.6) ? `PO-${s.int(10000, 99999)}` : null,
    lines,
    items: lines.map((l) => ({ sku: l.sku, name: l.name, imageUrl: l.imageUrl, sellingUnit: l.unit, quantity: l.quantity, unitPriceExVat: l.unitPriceExVat, lineTotalExVat: l.lineTotalExVat })),
    ...totals,
    amountPaid,
    outstanding: fromPennies(pennies(totals.totalIncVat) - pennies(amountPaid)),
    invoiceNumber: paymentStatus === 'CANCELLED' || paymentStatus === 'AWAITING_PAYMENT' ? null : ref('INV', 842 - i),
    timeline,
    notes: s.chance(0.35) ? [{ id: mockId('0104', i), author: staffName(), at: s.isoAgo(placedHoursAgo - 0.2), text: s.pick(['Priority Trade dispatch; customer requested afternoon site delivery.', 'Customer called to confirm delivery address.', 'Hold until bank transfer clears.', 'Leave with site manager if no answer.']) }] : [],
  };
});

// Click & Collect orders name the store they are collected from.
orders
  .filter((o) => o.deliveryMethod === 'COLLECTION')
  .forEach((o, i) => {
    const { id, name, addressLine1, townCity, postcode } = collectionStores[i % collectionStores.length];
    o.delivery.collectionPoint = { id, name, addressLine1, townCity, postcode };
  });

// Orders staff placed for a customer say so in their history.
for (const o of orders.filter((x) => x.channel === 'MANUAL')) o.timeline[0] = { ...o.timeline[0], label: 'Order placed by staff', by: staffNames[0] };

export const orderByNumber = (n) => orders.find((o) => o.orderNumber === n);

// ----------------------------------------------------------------------------- Invoices

export const invoices = orders
  .filter((o) => o.invoiceNumber)
  .map((o, i) => {
    const dueDays = o.paymentMethod === 'TRADE_INVOICE' ? 30 : 0;
    const issuedAt = o.placedAt;
    const status =
      o.refundStatus !== 'NONE' ? 'CREDITED'
        : o.paymentStatus === 'PAID' ? 'PAID'
          : o.paymentStatus === 'OVERDUE' ? 'OVERDUE'
            : s.weighted([['ISSUED', 4], ['UNPAID', 1], ['PARTIALLY_PAID', 1]]);
    const paid = status === 'PAID' ? o.totalIncVat : status === 'PARTIALLY_PAID' ? fromPennies(Math.round(pennies(o.totalIncVat) * 0.4)) : '0.00';
    return {
      id: mockId('0105', i + 1),
      number: o.invoiceNumber,
      orderId: o.id,
      orderNumber: o.orderNumber,
      customer: o.customer,
      issuedAt,
      dueAt: new Date(Date.parse(issuedAt) + dueDays * 86400000).toISOString(),
      terms: dueDays ? 'Net 30 (Trade account)' : 'Paid at checkout',
      status,
      lines: o.lines,
      subtotalExVat: o.subtotalExVat,
      discountExVat: o.discountExVat,
      deliveryExVat: o.deliveryExVat,
      vatAmount: o.vatAmount,
      totalIncVat: o.totalIncVat,
      amountPaid: paid,
      balance: fromPennies(pennies(o.totalIncVat) - pennies(paid)),
      poReference: o.poReference,
      sentTo: o.customer.email,
      sentAt: status === 'DRAFT' ? null : issuedAt,
    };
  });

// Manual drafts not yet tied to an order.
for (let i = 0; i < 4; i += 1) {
  const party = choosePartyOfType('TRADE');
  const lines = makeLines(party, s.int(1, 3));
  const totals = totalsFor(lines);
  invoices.unshift({
    id: mockId('0105', 900 + i),
    number: ref('INV', 860 + i),
    orderId: null,
    orderNumber: null,
    customer: { ...partyRef(party), accountType: 'TRADE' },
    issuedAt: s.isoAgo(s.int(1, 20)),
    dueAt: s.isoAhead(30 * 24),
    terms: 'Net 30 (Trade account)',
    status: 'DRAFT',
    lines,
    ...totals,
    amountPaid: '0.00',
    balance: totals.totalIncVat,
    poReference: `PO-${s.int(10000, 99999)}`,
    sentTo: party.email,
    sentAt: null,
  });
}

// ----------------------------------------------------------------------------- Payments

/** Attempt statuses follow the API; a refund shows in `refundedAmount`, not in the status. */
export const payments = orders
  .filter((o) => o.paymentMethod !== 'TRADE_INVOICE' || o.paymentStatus === 'PAID')
  .map((o, i) => {
    const status = { PENDING: 'PENDING', FAILED: 'FAILED', VOIDED: 'CANCELLED' }[paymentStates.get(o.id)] ?? 'SUCCEEDED';
    const provider = o.paymentMethod === 'PAYPAL' ? 'PayPal' : o.paymentMethod === 'BANK_TRANSFER' || o.paymentMethod === 'TRADE_INVOICE' ? 'Bank transfer' : 'Stripe';
    return {
      id: mockId('0106', i + 1),
      reference: provider === 'Stripe' ? `pi_3Q8x${(0x1a2b3c + i * 7919).toString(36).toUpperCase()}` : provider === 'PayPal' ? `PAYID-${(98123 + i * 31).toString(36).toUpperCase()}` : `BACS-${20261 + i}`,
      orderId: o.id,
      orderNumber: o.orderNumber,
      invoiceNumber: o.invoiceNumber,
      customer: o.customer,
      provider,
      method: o.paymentMethod,
      cardLast4: provider === 'Stripe' ? String(s.int(1000, 9999)) : null,
      amount: o.totalIncVat,
      refundedAmount: o.refundStatus === 'REFUNDED' ? o.totalIncVat : o.refundStatus === 'PARTIALLY_REFUNDED' ? fromPennies(Math.round(pennies(o.totalIncVat) * 0.3)) : '0.00',
      status,
      verification: status === 'SUCCEEDED' ? s.weighted([['VERIFIED', 9], ['NEEDS_REVIEW', 1]]) : status === 'FAILED' ? 'NEEDS_REVIEW' : status === 'PENDING' ? 'UNVERIFIED' : 'VERIFIED',
      failureReason: status === 'FAILED' ? s.pick(['Card declined (insufficient funds)', '3D Secure authentication failed', 'Card expired']) : null,
      createdAt: o.placedAt,
      lastSyncedAt: o.placedAt,
    };
  });

// Money taken that does not pay an order: held until staff refund it whole.
[
  ['DUPLICATE', 'Second payment for an order that was already paid.'],
  ['AMOUNT_MISMATCH', 'The provider took a different amount from the order total.'],
].forEach(([status, failureReason], i) => {
  const original = payments.filter((p) => p.provider === 'Stripe' && p.status === 'SUCCEEDED' && p.refundedAmount === '0.00')[i + 1];
  payments.splice(i * 3 + 2, 0, { ...original, id: mockId('0106', 900 + i), reference: `${original.reference}H`, status, verification: 'NEEDS_REVIEW', failureReason });
});

// --------------------------------------------------------------------------- Quotations

/**
 * Quotes follow the API (BBEW-Backend quotations/domain/quote.js): Trade accounts only,
 * statuses REQUESTED → SENT → (REVISION_REQUESTED → SENT) → ACCEPTED → CONVERTED, or
 * DECLINED / CANCELLED. A SENT or ACCEPTED quote past its date shows as EXPIRED. `draft`
 * and `pendingApproval` are mock-only flags (unsent version; discount waiting for sign-off).
 */
const QUOTE_STAGE_WEIGHTS = [['REQUESTED', 7], ['DRAFT', 4], ['PENDING_APPROVAL', 4], ['SENT', 10], ['EXPIRED', 4], ['REVISION_REQUESTED', 3], ['ACCEPTED', 6], ['DECLINED', 3], ['CANCELLED', 2], ['CONVERTED', 4]];
const QUOTE_STATUS_OF = { REQUESTED: 'REQUESTED', DRAFT: 'REQUESTED', PENDING_APPROVAL: 'REQUESTED', SENT: 'SENT', EXPIRED: 'SENT', REVISION_REQUESTED: 'REVISION_REQUESTED', ACCEPTED: 'ACCEPTED', DECLINED: 'DECLINED', CANCELLED: 'CANCELLED', CONVERTED: 'CONVERTED' };

export const quotations = Array.from({ length: 48 }, (_, i) => {
  const party = chooseParty([['TRADE', 100]]);
  const stage = s.weighted(QUOTE_STAGE_WEIGHTS);
  const status = QUOTE_STATUS_OF[stage];
  const lines = makeLines(party, s.int(2, 8), { maxQty: 60 }).map((l) => ({ ...l, requestedQuantity: l.quantity, discountPercent: s.pick([0, 5, 7.5, 10, stage === 'PENDING_APPROVAL' ? 15 : 12.5]) }));
  const priced = lines
    .map((l) => ({ ...l, discountExVat: fromPennies(Math.round((pennies(l.unitPriceExVat) * l.quantity * l.discountPercent) / 100)) }))
    .map((l) => ({ ...l, lineTotalExVat: fromPennies(pennies(mulMoney(l.unitPriceExVat, l.quantity)) - pennies(l.discountExVat)) }));
  const deliveryExVat = s.pick(['0.00', '10.00', '25.00']);
  const totals = totalsFor(priced, deliveryExVat);
  const createdHours = s.int(30, 900);
  const issued = !['REQUESTED', 'DRAFT', 'PENDING_APPROVAL'].includes(stage);
  const version = issued ? s.int(1, 3) : stage === 'REQUESTED' ? 0 : 1;
  const maxDiscount = Math.max(...priced.map((l) => l.discountPercent));
  const owner = staffName();
  const requestMessage = s.pick(['Please quote for the attached schedule, delivery to site in January.', 'Need best trade price for bulk quantity.', 'Can you match a competitor price on the cable?', 'Phased delivery required over three weeks.']);
  const versions = Array.from({ length: version }, (_, v) => ({
    version: v + 1,
    at: s.isoAgo(createdHours - 4 - v * 30),
    by: owner,
    note: v === 0 ? 'Prices as discussed on the phone.' : s.pick(['Revised cable price', 'Added delivery charge', 'Quantities updated per customer']),
    internalNote: s.chance(0.4) ? 'Margin checked against supplier price list.' : null,
    validUntil: stage === 'EXPIRED' && v === version - 1 ? s.isoAgo(s.int(24, 300)) : s.isoAhead(s.int(24, 30 * 24)),
    totalIncVat: totals.totalIncVat,
  }));
  const activity = [{ label: 'Quote requested', at: s.isoAgo(createdHours), by: party.name, note: requestMessage }];
  for (const v of versions) activity.push({ label: `Version ${v.version} sent`, at: v.at, by: v.by, note: v.note });
  if (stage === 'REVISION_REQUESTED') activity.push({ label: 'Revision requested', at: s.isoAgo(Math.max(createdHours - 60, 2)), by: party.name, note: 'Better price on the SWA cable and a later delivery date, please.' });
  if (['ACCEPTED', 'CONVERTED'].includes(stage)) activity.push({ label: `Version ${version} accepted`, at: s.isoAgo(Math.max(createdHours - 80, 2)), by: party.name });
  if (stage === 'DECLINED') activity.push({ label: 'Quote declined', at: s.isoAgo(Math.max(createdHours - 80, 2)), by: party.name, note: 'Went with another supplier.' });
  if (stage === 'CANCELLED') activity.push({ label: 'Quote cancelled', at: s.isoAgo(Math.max(createdHours - 40, 2)), by: owner, note: 'Customer project postponed.' });
  const convertedOrder = stage === 'CONVERTED' ? orders[s.int(0, 20)] : null;
  if (convertedOrder) activity.push({ label: `Ordered as #${convertedOrder.orderNumber}`, at: s.isoAgo(Math.max(createdHours - 90, 1)), by: party.name });
  return {
    id: mockId('0107', i + 1),
    number: `Q-${String(418 - i).padStart(6, '0')}`,
    version,
    customer: { ...partyRef(party), accountType: 'TRADE' },
    status,
    draft: stage === 'DRAFT',
    pendingApproval: stage === 'PENDING_APPROVAL',
    projectName: s.pick(['Aston Cross warehouse refit', 'School LED upgrade', 'New-build flats phase 2', 'Office rewire Level 3', 'Car park lighting', 'Retail unit fit-out', null]),
    requestMessage,
    requestItems: priced.map((l) => ({ productId: l.productId, sku: l.sku, name: l.name, quantity: l.requestedQuantity, note: null })),
    lines: priced,
    ...totals,
    maxDiscountPercent: maxDiscount,
    validUntil: versions.at(-1)?.validUntil ?? null,
    createdAt: s.isoAgo(createdHours),
    statusChangedAt: activity.at(-1).at,
    owner,
    convertedOrderNumber: convertedOrder?.orderNumber ?? null,
    convertedOrderId: convertedOrder?.id ?? null,
    revisionNote: stage === 'REVISION_REQUESTED' ? 'Better price on the SWA cable and a later delivery date, please.' : null,
    cancelReason: stage === 'CANCELLED' ? 'Customer project postponed.' : null,
    versions,
    messages: s.chance(0.5)
      ? [
          { id: mockId('0110', i * 3 + 1), from: 'CUSTOMER', author: party.name, body: 'Can you confirm lead time on the larger items?', at: s.isoAgo(Math.max(createdHours - 10, 3)) },
          { id: mockId('0110', i * 3 + 2), from: 'STAFF', author: owner, body: 'Two to three working days from our Trafford Park warehouse.', at: s.isoAgo(Math.max(createdHours - 12, 2)) },
        ]
      : [],
    activity,
  };
});

// ------------------------------------------------------------------------------ Baskets

export const baskets = Array.from({ length: 40 }, (_, i) => {
  const party = chooseParty([['TRADE', 35], ['REGULAR', 45], ['GUEST', 20]]);
  const status = s.weighted([['ACTIVE', 12], ['ABANDONED', 9], ['CONVERTED', 5], ['EXPIRED', 2]]);
  const lines = makeLines(party, s.int(1, 6));
  const totals = totalsFor(lines);
  const lastHours = status === 'ACTIVE' ? s.int(0, 40) : s.int(30, 700);
  return {
    id: mockId('0108', i + 1),
    reference: `BSK-${77120 - i * 13}`,
    customer: { ...partyRef(party), accountType: party.type === 'TRADE' ? 'TRADE' : 'RETAIL' },
    status,
    lines,
    itemCount: lines.reduce((n, l) => n + l.quantity, 0),
    ...totals,
    createdAt: s.isoAgo(lastHours + s.int(1, 200)),
    lastActivityAt: s.isoAgo(lastHours),
    device: s.pick(['Desktop · Chrome', 'iPhone · Safari', 'Android · Chrome', 'Desktop · Edge']),
    recoveryEmailSentAt: status === 'ABANDONED' && s.chance(0.6) ? s.isoAgo(lastHours - 24) : null,
    convertedOrderNumber: status === 'CONVERTED' ? orders[s.int(0, 40)].orderNumber : null,
    couponCode: s.chance(0.15) ? s.pick(['TRADE10', 'WINTER5', 'FIRSTORDER']) : null,
  };
});

// ------------------------------------------------------------------- Returns and refunds

const RETURN_REASONS = ['Damaged in transit', 'Wrong item sent', 'Faulty on installation', 'No longer required', 'Ordered in error', 'Not as described'];
const deliveredOrders = orders.filter((o) => o.status === 'COMPLETED');

export const returns = deliveredOrders.slice(0, 22).map((o, i) => {
  const status = o.returned ? 'COMPLETED' : s.weighted([['REQUESTED', 5], ['APPROVED', 3], ['AWAITING_RETURN', 3], ['RECEIVED', 2], ['INSPECTED', 2], ['COMPLETED', 3], ['REJECTED', 1]]);
  const lines = s.some(o.lines, s.int(1, Math.min(2, o.lines.length))).map((l) => ({ ...l, returnQuantity: Math.max(1, Math.round(l.quantity / s.int(1, 4))), condition: ['RECEIVED', 'INSPECTED', 'COMPLETED'].includes(status) ? s.pick(['RESALEABLE', 'DAMAGED', 'FAULTY']) : null }));
  const value = sumMoney(lines.map((l) => mulMoney(l.unitPriceExVat, l.returnQuantity)));
  return {
    id: mockId('0109', i + 1),
    number: ref('RMA', 112 - i),
    orderId: o.id,
    orderNumber: o.orderNumber,
    invoiceNumber: o.invoiceNumber,
    customer: o.customer,
    status,
    reason: s.pick(RETURN_REASONS),
    customerComment: s.pick(['Box arrived crushed, two units cracked.', 'Received 2.5mm instead of 1.5mm.', 'Unit trips immediately when energised.', 'Project cancelled, items unopened.']),
    lines,
    valueExVat: value,
    valueIncVat: addMoney(value, vatOf(value)),
    returnMethod: s.pick(['COURIER_COLLECTION', 'CUSTOMER_DROP_OFF', 'TRADE_COUNTER']),
    returnTracking: ['AWAITING_RETURN', 'RECEIVED', 'INSPECTED', 'COMPLETED'].includes(status) ? `RM${s.int(100000000, 999999999)}GB` : null,
    requestedAt: s.isoAgo(s.int(5, 300)),
    evidence: s.chance(0.6) ? ['photo-damage-1.jpg', 'photo-label.jpg'].slice(0, s.int(1, 2)) : [],
    restockQuantity: status === 'COMPLETED' ? s.int(0, 4) : null,
  };
});

/**
 * Refund statuses follow the API: PENDING, SUCCEEDED, FAILED. `approval` (AWAITING,
 * APPROVED, PROCESSING) and the REJECTED status are mock-only: the designs' finance
 * sign-off (120–124, 166), which the API does not have.
 */
const REFUND_STATUS_OF = { PENDING: 'PENDING', APPROVED: 'PENDING', PROCESSING: 'PENDING', COMPLETED: 'SUCCEEDED', REJECTED: 'REJECTED', FAILED: 'FAILED' };
const REFUND_APPROVAL_OF = { PENDING: 'AWAITING', APPROVED: 'APPROVED', PROCESSING: 'PROCESSING' };
const REFUND_STAGE_WEIGHTS = [['PENDING', 6], ['APPROVED', 4], ['PROCESSING', 3], ['COMPLETED', 8], ['REJECTED', 2], ['FAILED', 1]];

export const refunds = Array.from({ length: 26 }, (_, i) => {
  const rma = returns[i % returns.length];
  const order = i < returns.length ? orderByNumber(rma.orderNumber) : s.pick(orders.filter((o) => o.paymentStatus === 'PAID' && o.refundStatus === 'NONE'));
  const stage = s.weighted(REFUND_STAGE_WEIGHTS);
  const type = s.chance(0.55) ? 'PARTIAL' : 'FULL';
  const amount = type === 'FULL' ? order.totalIncVat : fromPennies(Math.round(pennies(order.totalIncVat) * s.pick([0.2, 0.35, 0.5])));
  const requestedHours = s.int(2, 400);
  return {
    id: mockId('0110', i + 1),
    number: ref('REF', 91 - i),
    orderId: order.id,
    orderNumber: order.orderNumber,
    invoiceNumber: order.invoiceNumber,
    returnNumber: i < returns.length ? rma.number : null,
    customer: order.customer,
    status: REFUND_STATUS_OF[stage],
    approval: REFUND_APPROVAL_OF[stage] ?? null,
    type,
    amount,
    orderTotal: order.totalIncVat,
    reason: i < returns.length ? rma.reason : s.pick(['Price adjustment', 'Late delivery goodwill', 'Duplicate charge', 'Order cancelled']),
    method: order.paymentMethod === 'TRADE_INVOICE' ? 'ACCOUNT_CREDIT' : s.weighted([['ORIGINAL_PAYMENT', 8], ['BANK_TRANSFER', 2]]),
    requestedAt: s.isoAgo(requestedHours),
    requestedBy: staffName(),
    approvedBy: ['APPROVED', 'PROCESSING', 'COMPLETED'].includes(stage) ? staffName() : null,
    approvedAt: ['APPROVED', 'PROCESSING', 'COMPLETED'].includes(stage) ? s.isoAgo(requestedHours - 3) : null,
    completedAt: stage === 'COMPLETED' ? s.isoAgo(requestedHours - 30) : null,
    providerReference: ['PROCESSING', 'COMPLETED', 'FAILED'].includes(stage) ? `re_3Q${(0x9f00 + i * 977).toString(36).toUpperCase()}` : null,
    creditNoteNumber: stage === 'COMPLETED' ? ref('CN', 42 - i) : null,
    rejectionReason: stage === 'REJECTED' ? 'Return window of 30 days has passed.' : null,
    failureReason: stage === 'FAILED' ? 'Card account closed; refund by bank transfer instead.' : null,
  };
});

// ------------------------------------------------------------------------- Credit notes

export const creditNotes = Array.from({ length: 18 }, (_, i) => {
  const refund = refunds[i];
  const order = orderByNumber(refund.orderNumber);
  const lines = order.lines.slice(0, s.int(1, order.lines.length)).map((l) => ({ ...l, quantity: Math.max(1, Math.round(l.quantity / 3)) }))
    .map((l) => ({ ...l, lineTotalExVat: mulMoney(l.unitPriceExVat, l.quantity) }));
  const subtotalExVat = sumMoney(lines.map((l) => l.lineTotalExVat));
  const vatAmount = vatOf(subtotalExVat);
  const status = refund.creditNoteNumber ? s.weighted([['ISSUED', 3], ['APPLIED', 2]]) : s.weighted([['DRAFT', 3], ['ISSUED', 2], ['VOID', 0.5]]);
  return {
    id: mockId('0111', i + 1),
    number: refund.creditNoteNumber ?? ref('CN', 60 - i),
    invoiceNumber: order.invoiceNumber,
    orderNumber: order.orderNumber,
    refundNumber: refund.number,
    customer: order.customer,
    status,
    reason: refund.reason,
    lines,
    subtotalExVat,
    vatAmount,
    totalIncVat: addMoney(subtotalExVat, vatAmount),
    issuedAt: status === 'DRAFT' ? null : s.isoAgo(s.int(2, 300)),
    createdAt: s.isoAgo(s.int(300, 500)),
    createdBy: staffName(),
    settlement: s.pick(['REFUND_TO_PAYMENT', 'ACCOUNT_CREDIT']),
  };
});
