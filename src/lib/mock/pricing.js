import { commerceProducts, parties } from './commerce';
import { fromPennies, createSeed, mockId, pennies } from './seed';

/**
 * Pricing (designs 27 and 37), shaped after the backend's pricing API
 * (`BBEW-Backend/docs/api/pricing.md`): price lists with quantity breaks, customer groups,
 * account price lists, agreed prices and promotions. Prices are ex VAT, as strings.
 */
const s = createSeed(20261227);

const products = commerceProducts.slice(0, 40);

const priceOf = (p, factor) => fromPennies(Math.round(pennies(p.priceExVat) * factor));

export const priceLists = [
  { id: mockId('0801', 1), name: 'Retail', kind: 'RETAIL', description: 'Default prices for everyone.', isActive: true },
  { id: mockId('0801', 2), name: 'Trade', kind: 'TRADE', description: 'Approved Trade accounts with Trade access.', isActive: true },
  { id: mockId('0801', 3), name: 'Contractor gold', kind: 'CUSTOM', description: 'High-volume electrical contractors.', isActive: true },
  { id: mockId('0801', 4), name: 'Housing association framework', kind: 'CUSTOM', description: 'Framework agreement prices.', isActive: true },
  { id: mockId('0801', 5), name: 'Legacy 2025 cable list', kind: 'CUSTOM', description: 'Kept for reference.', isActive: false },
  { id: mockId('0801', 6), name: 'Autumn trade counter offers', kind: 'CUSTOM', description: 'Counter prices for the autumn; no group uses it now.', isActive: true },
];

/** Prices per list: { listId, productId, minQuantity, unitPrice }. */
export const prices = [];
for (const p of products) {
  prices.push({ listId: priceLists[0].id, productId: p.id, minQuantity: 1, unitPrice: p.priceExVat });
  prices.push({ listId: priceLists[1].id, productId: p.id, minQuantity: 1, unitPrice: p.tradePriceExVat });
  if (s.chance(0.4)) prices.push({ listId: priceLists[1].id, productId: p.id, minQuantity: s.pick([10, 25, 50]), unitPrice: priceOf(p, 0.85) });
  if (s.chance(0.5)) prices.push({ listId: priceLists[2].id, productId: p.id, minQuantity: 1, unitPrice: priceOf(p, 0.82) });
  if (s.chance(0.25)) prices.push({ listId: priceLists[3].id, productId: p.id, minQuantity: 1, unitPrice: priceOf(p, 0.8) });
  if (s.chance(0.2)) prices.push({ listId: priceLists[4].id, productId: p.id, minQuantity: 1, unitPrice: priceOf(p, 0.88) });
}

const trade = parties.filter((p) => p.type === 'TRADE');

export const customerGroups = [
  { id: mockId('0802', 1), name: 'Electrical contractors', description: 'Contractors buying weekly.', priceListId: priceLists[2].id, memberIds: trade.slice(0, 4).map((p) => p.id) },
  { id: mockId('0802', 2), name: 'Housing associations', description: 'Framework customers.', priceListId: priceLists[3].id, memberIds: trade.slice(4, 6).map((p) => p.id) },
  { id: mockId('0802', 3), name: 'Lighting specialists', description: 'Promotions only; no own list.', priceListId: null, memberIds: trade.slice(6, 8).map((p) => p.id) },
];

/** Account pricing: an own price list and/or agreed prices. */
export const accountPricing = trade.slice(0, 10).map((p, i) => ({
  accountId: p.id,
  priceListId: i === 1 ? priceLists[3].id : null,
}));

export const agreedPrices = trade.slice(0, 7).flatMap((p, i) =>
  s.some(products, s.int(1, 3)).map((prod, j) => ({
    id: mockId('0803', i * 10 + j + 1),
    accountId: p.id,
    productId: prod.id,
    minQuantity: j === 0 ? 1 : s.pick([1, 10, 50]),
    unitPrice: priceOf(prod, s.pick([0.75, 0.78, 0.8])),
    validFrom: s.isoAgo(24 * s.int(10, 200)),
    validTo: s.chance(0.6) ? s.isoAhead(24 * s.int(10, 300)) : null,
    note: s.pick(['Agreed on annual review', 'Price match against competitor', 'Project pricing', '']),
  })),
);

export const promotions = [
  ['Winter lighting 10% off', 'LINE', 'PERCENT_OFF', '10', 'EVERYONE', -20, 30, false],
  ['Trade cable week', 'LINE', 'PERCENT_OFF', '7.5', 'TRADE', -2, 5, false],
  ['£25 off orders over £300', 'BASKET', 'AMOUNT_OFF', '25.00', 'RETAIL', -40, 20, true],
  ['Contractor RCBO fixed price', 'LINE', 'FIXED_PRICE', '14.95', 'GROUPS', 3, 40, false],
  ['Black Friday 15%', 'LINE', 'PERCENT_OFF', '15', 'EVERYONE', -45, -20, false],
  ['New Year clearance', 'LINE', 'PERCENT_OFF', '20', 'EVERYONE', 14, 45, false],
].map(([name, scope, discountType, discountValue, audience, startDays, endDays, requiresCoupon], i) => ({
  id: mockId('0804', i + 1),
  name,
  scope,
  discountType,
  discountValue,
  audience,
  groupIds: audience === 'GROUPS' ? [customerGroups[0].id] : [],
  appliesToAllProducts: i % 2 === 0,
  // API shape { kind, id, exclude }; `name` is mock-only so the preview can match a category.
  targets: i % 2 === 0 ? [] : [{ kind: 'CATEGORY', id: mockId('0806', i + 1), name: s.pick(['Cables & Wiring', 'Lighting', 'Circuit Protection']), exclude: false }],
  minQuantity: scope === 'LINE' ? 1 : null,
  minSubtotal: scope === 'BASKET' ? '300.00' : null,
  maxDiscountAmount: null,
  startsAt: new Date(Date.parse(s.isoAgo(0)) + startDays * 86400000).toISOString(),
  endsAt: new Date(Date.parse(s.isoAgo(0)) + endDays * 86400000).toISOString(),
  isActive: true,
  requiresCoupon,
  coupons: requiresCoupon ? [{ id: mockId('0805', i + 1), code: 'SAVE25', maxRedemptions: 500, maxRedemptionsPerAccount: 1, redemptionCount: s.int(20, 180), startsAt: null, endsAt: null, isActive: true }] : [],
}));

export const pricingProducts = products;
