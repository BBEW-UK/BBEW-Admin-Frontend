import { ApiError, ApiNotAvailableError } from '@/lib/api/errors';
import { apiRequest, mediaUrl, toQuery } from '@/lib/api/http';
import { parties } from '@/lib/mock/commerce';
import { delay } from '@/lib/mock/delay';
import { accountPricing as accountSeed, agreedPrices as agreedSeed, customerGroups as groupSeed, priceLists as listSeed, prices as priceSeed, pricingProducts, promotions as promoSeed } from '@/lib/mock/pricing';
import { fromPennies, MOCK_NOW, mockId, pennies } from '@/lib/mock/seed';

import { collectPages, countOf } from './live';
import { summaryOf } from './reports';
import { clone, defineService } from './service';

/**
 * Pricing admin (designs 27 and 37), live on BBEW-Backend `/admin/pricing`
 * (docs/api/pricing.md). Price sources, in precedence order, are the API's: agreed price
 * (ACCOUNT_OVERRIDE), the account's own list, its group's list, Trade, Retail.
 */
export const PRICE_SOURCES = ['QUOTE', 'ACCOUNT_OVERRIDE', 'ACCOUNT_LIST', 'GROUP_LIST', 'TRADE_LIST', 'RETAIL_LIST'];

const fail = (code, message, status = 400) => new ApiError({ code, message, status });
const lists = clone(listSeed);
let prices = clone(priceSeed);
const groups = clone(groupSeed);
const accounts = clone(accountSeed);
let agreed = clone(agreedSeed);
const promotions = clone(promoSeed);
const VAT = 20;

const product = (id) => pricingProducts.find((p) => p.id === id);
const party = (id) => parties.find((p) => p.id === id);
const pair = (net) => ({ net, gross: fromPennies(Math.round((pennies(net) * (100 + VAT)) / 100)) });
const MONEY = /^\d+(\.\d{1,4})?$/;

function promotionStatus(p) {
  if (!p.isActive) return 'INACTIVE';
  if (Date.parse(p.startsAt) > MOCK_NOW) return 'SCHEDULED';
  if (p.endsAt && Date.parse(p.endsAt) <= MOCK_NOW) return 'ENDED';
  return 'RUNNING';
}

function groupOf(accountId) {
  return groups.find((g) => g.memberIds.includes(accountId)) ?? null;
}

/** The base price for a quantity in a list: the highest break the quantity reaches. */
function breakPrice(listId, productId, quantity) {
  const rows = prices.filter((x) => x.listId === listId && x.productId === productId && x.minQuantity <= quantity).sort((a, b) => b.minQuantity - a.minQuantity);
  return rows[0] ?? null;
}

const mock = {
  async summary() {
    await delay(240);
    const running = promotions.filter((p) => promotionStatus(p) === 'RUNNING');
    return {
      lists: lists.filter((l) => l.isActive).length,
      customLists: lists.filter((l) => l.kind === 'CUSTOM').length,
      groups: groups.length,
      accountsWithPricing: new Set([...accounts.filter((a) => a.priceListId).map((a) => a.accountId), ...agreed.map((a) => a.accountId), ...groups.flatMap((g) => g.memberIds)]).size,
      agreedPrices: agreed.length,
      breaks: prices.filter((x) => x.minQuantity > 1).length,
      running: running.length,
      scheduled: promotions.filter((p) => promotionStatus(p) === 'SCHEDULED').length,
      coupons: promotions.flatMap((p) => p.coupons).length,
    };
  },

  // ---------------------------------------------------------------- price lists
  async priceLists() {
    await delay(220);
    return lists.map((l) => ({
      ...clone(l),
      productCount: new Set(prices.filter((x) => x.listId === l.id).map((x) => x.productId)).size,
      breakCount: prices.filter((x) => x.listId === l.id && x.minQuantity > 1).length,
      groupCount: groups.filter((g) => g.priceListId === l.id).length,
      accountCount: accounts.filter((a) => a.priceListId === l.id).length,
    }));
  },
  async listPrices(listId, { q = '' } = {}) {
    await delay(260);
    const term = q.trim().toLowerCase();
    const ids = [...new Set(prices.filter((x) => x.listId === listId).map((x) => x.productId))];
    return ids
      .map(product)
      .filter((p) => p && (!term || `${p.sku} ${p.name}`.toLowerCase().includes(term)))
      .map((p) => ({
        product: { id: p.id, sku: p.sku, name: p.name, category: p.category, imageUrl: p.imageUrl },
        breaks: prices
          .filter((x) => x.listId === listId && x.productId === p.id)
          .sort((a, b) => a.minQuantity - b.minQuantity)
          .map((x) => ({ minQuantity: x.minQuantity, unitPrice: pair(x.unitPrice) })),
      }));
  },
  async setPrice(listId, { productId, minQuantity = 1, unitPrice }) {
    await delay(300);
    if (!MONEY.test(String(unitPrice))) throw fail('INVALID_AMOUNT', 'Enter a price like 4.20 (up to 4 decimal places).');
    if (!(Number(minQuantity) >= 1)) throw fail('INVALID_AMOUNT', 'The quantity break starts at 1.');
    const existing = prices.find((x) => x.listId === listId && x.productId === productId && x.minQuantity === Number(minQuantity));
    if (existing) existing.unitPrice = String(unitPrice);
    else prices.push({ listId, productId, minQuantity: Number(minQuantity), unitPrice: String(unitPrice) });
  },
  async removePrice(listId, { productId, minQuantity }) {
    await delay(260);
    prices = prices.filter((x) => !(x.listId === listId && x.productId === productId && x.minQuantity === minQuantity));
  },
  async createList({ name, description }) {
    await delay(320);
    if (!name?.trim()) throw fail('VALIDATION_FAILED', 'Enter a name.');
    if (lists.some((l) => l.name.toLowerCase() === name.trim().toLowerCase())) throw fail('NAME_TAKEN', 'A price list with that name exists.', 409);
    const l = { id: mockId('0801', 900 + lists.length), name: name.trim(), kind: 'CUSTOM', description: description ?? '', isActive: true };
    lists.push(l);
    return clone(l);
  },
  async setListActive(id, isActive) {
    await delay(260);
    const l = lists.find((x) => x.id === id);
    if (l.kind !== 'CUSTOM') throw fail('STANDARD_PRICE_LIST', 'Retail and Trade lists always stay active.', 409);
    if (!isActive && (groups.some((g) => g.priceListId === id) || accounts.some((a) => a.priceListId === id))) throw fail('IN_USE', 'Groups or accounts use this list. Move them first.', 409);
    l.isActive = isActive;
  },
  /** Only a custom list that is switched off and unused can go, with its prices. */
  async deleteList(id) {
    await delay(320);
    const index = lists.findIndex((x) => x.id === id);
    if (index === -1) throw fail('NOT_FOUND', 'That price list no longer exists.', 404);
    const l = lists[index];
    if (l.kind !== 'CUSTOM') throw fail('STANDARD_PRICE_LIST', 'The Retail and Trade lists cannot be removed.', 409);
    if (l.isActive) throw fail('PRICE_LIST_ACTIVE', 'Deactivate the list before you remove it.', 409);
    if (groups.some((g) => g.priceListId === id) || accounts.some((a) => a.priceListId === id)) throw fail('IN_USE', 'Groups or accounts use this list. Move them first.', 409);
    lists.splice(index, 1);
    prices = prices.filter((x) => x.listId !== id);
  },
  /** Trade and Retail list prices side by side, for a quantity. */
  async compare({ productId, quantity = 1 }) {
    await delay(200);
    const p = product(productId);
    if (!p) return null;
    const qty = Math.max(1, Number(quantity) || 1);
    const [retail, tradeRow] = [lists[0].id, lists[1].id].map((listId) => breakPrice(listId, productId, qty));
    const side = (row) => (row ? { ...pair(row.unitPrice), breakQuantity: row.minQuantity } : null);
    return {
      product: { id: p.id, sku: p.sku, name: p.name, imageUrl: p.imageUrl },
      retail: side(retail),
      trade: side(tradeRow),
    };
  },
  products: async (q = '') => {
    const term = q.toLowerCase();
    return pricingProducts.filter((p) => !term || `${p.sku} ${p.name}`.toLowerCase().includes(term)).slice(0, 10).map(({ id, sku, name }) => ({ id, sku, name }));
  },

  // ---------------------------------------------------------------- customer groups
  async groups() {
    await delay(220);
    return groups.map((g) => ({
      id: g.id,
      name: g.name,
      description: g.description,
      priceListId: g.priceListId,
      priceList: lists.find((l) => l.id === g.priceListId) ?? null,
      memberCount: g.memberIds.length,
      promotionCount: promotions.filter((p) => p.groupIds.includes(g.id)).length,
    }));
  },
  /** One group with its members (accountId, name, accountType). */
  async group(id) {
    await delay(200);
    const g = groups.find((x) => x.id === id);
    if (!g) throw fail('NOT_FOUND', 'That group no longer exists.', 404);
    return {
      ...(await mock.groups()).find((x) => x.id === id),
      members: g.memberIds.map(party).filter(Boolean).map((p) => ({ accountId: p.id, code: p.code, name: p.company ?? p.name, accountType: p.type === 'TRADE' ? 'TRADE' : 'RETAIL' })),
    };
  },
  async saveGroup({ id, name, description, priceListId }) {
    await delay(300);
    if (!name?.trim()) throw fail('VALIDATION_FAILED', 'Enter a name.');
    if (groups.some((g) => g.id !== id && g.name.toLowerCase() === name.trim().toLowerCase())) throw fail('NAME_TAKEN', 'A group with that name exists.', 409);
    const list = priceListId ? lists.find((l) => l.id === priceListId) : null;
    if (list && list.kind !== 'CUSTOM') throw fail('STANDARD_PRICE_LIST', 'Groups use a custom list, not Retail or Trade.', 409);
    if (id) Object.assign(groups.find((g) => g.id === id), { name: name.trim(), description, priceListId: priceListId || null });
    else groups.push({ id: mockId('0802', 900 + groups.length), name: name.trim(), description, priceListId: priceListId || null, memberIds: [] });
  },
  async addMember(groupId, accountId) {
    await delay(260);
    const other = groupOf(accountId);
    if (other && other.id !== groupId) throw fail('ACCOUNT_IN_OTHER_GROUP', `This account is in ${other.name}. Remove it from that group first.`, 409);
    const g = groups.find((x) => x.id === groupId);
    if (!g.memberIds.includes(accountId)) g.memberIds.push(accountId);
  },
  async removeMember(groupId, accountId) {
    await delay(240);
    const g = groups.find((x) => x.id === groupId);
    g.memberIds = g.memberIds.filter((x) => x !== accountId);
  },

  // ---------------------------------------------------------------- account pricing (27)
  /** Accounts with any personal pricing: own list, group or agreed prices. */
  async accounts({ q = '', filter = 'ALL' } = {}) {
    await delay(260);
    const term = q.trim().toLowerCase();
    return parties
      .filter((p) => p.type !== 'GUEST')
      .map((p) => {
        const own = accounts.find((a) => a.accountId === p.id);
        const group = groupOf(p.id);
        const theirs = agreed.filter((a) => a.accountId === p.id);
        return {
          id: p.id,
          code: p.code,
          name: p.company ?? p.name,
          type: p.type,
          priceList: own?.priceListId ? lists.find((l) => l.id === own.priceListId) : null,
          group: group ? { id: group.id, name: group.name } : null,
          agreedCount: theirs.length,
          expiringSoon: theirs.filter((a) => a.validTo && Date.parse(a.validTo) - MOCK_NOW < 30 * 86400000).length,
        };
      })
      .filter((a) => (filter === 'ALL' ? a.priceList || a.group || a.agreedCount : filter === 'LIST' ? a.priceList : filter === 'GROUP' ? a.group : filter === 'AGREED' ? a.agreedCount : true))
      .filter((a) => !term || `${a.name} ${a.code}`.toLowerCase().includes(term));
  },
  async allAccounts() {
    return parties.filter((p) => p.type !== 'GUEST').map((p) => ({ id: p.id, code: p.code, name: p.company ?? p.name, type: p.type }));
  },
  async account(accountId) {
    await delay(240);
    const p = party(accountId);
    const own = accounts.find((a) => a.accountId === accountId);
    const group = groupOf(accountId);
    return {
      id: p.id,
      code: p.code,
      name: p.company ?? p.name,
      type: p.type,
      priceList: own?.priceListId ? clone(lists.find((l) => l.id === own.priceListId)) : null,
      group: group ? { id: group.id, name: group.name, priceList: lists.find((l) => l.id === group.priceListId) ?? null } : null,
      agreedPrices: agreed
        .filter((a) => a.accountId === accountId)
        .map((a) => ({ ...clone(a), product: { id: a.productId, sku: product(a.productId)?.sku, name: product(a.productId)?.name, imageUrl: product(a.productId)?.imageUrl }, unitPrice: pair(a.unitPrice), status: a.validTo && Date.parse(a.validTo) <= MOCK_NOW ? 'EXPIRED' : Date.parse(a.validFrom) > MOCK_NOW ? 'SCHEDULED' : 'ACTIVE' })),
    };
  },
  async setAccountList(accountId, priceListId) {
    await delay(280);
    const list = priceListId ? lists.find((l) => l.id === priceListId) : null;
    if (list && list.kind !== 'CUSTOM') throw fail('STANDARD_PRICE_LIST', 'Assign a custom list; Retail and Trade apply automatically.', 409);
    const own = accounts.find((a) => a.accountId === accountId);
    if (own) own.priceListId = priceListId || null;
    else accounts.push({ accountId, priceListId: priceListId || null });
  },
  async addAgreed(accountId, { productId, minQuantity = 1, unitPrice, validFrom, validTo, note }) {
    await delay(320);
    if (!productId) throw fail('UNKNOWN_REFERENCE', 'Choose a product.');
    if (!MONEY.test(String(unitPrice ?? ''))) throw fail('INVALID_AMOUNT', 'Enter a price like 4.20.');
    if (validFrom && validTo && Date.parse(validFrom) >= Date.parse(validTo)) throw fail('INVALID_DATE_RANGE', 'The start must be before the end.');
    if (agreed.some((a) => a.accountId === accountId && a.productId === productId && a.minQuantity === Number(minQuantity))) throw fail('AGREED_PRICE_EXISTS', 'This account already has a price for that product and quantity.', 409);
    agreed.push({ id: mockId('0803', 900 + agreed.length), accountId, productId, minQuantity: Number(minQuantity), unitPrice: String(unitPrice), validFrom: validFrom || new Date(MOCK_NOW).toISOString(), validTo: validTo || null, note: note ?? '' });
  },
  async removeAgreed(id) {
    await delay(240);
    agreed = agreed.filter((a) => a.id !== id);
  },

  // ---------------------------------------------------------------- promotions
  async promotions({ tab = 'ALL', q = '' } = {}) {
    await delay(240);
    const term = q.trim().toLowerCase();
    return promotions
      .map(({ coupons, ...p }) => ({ ...clone(p), status: promotionStatus(p), couponCount: coupons.length, groups: groups.filter((g) => p.groupIds.includes(g.id)).map((g) => ({ id: g.id, name: g.name })) }))
      .filter((p) => (tab === 'ALL' || p.status === tab || (tab === 'COUPON' && p.requiresCoupon)) && (!term || p.name.toLowerCase().includes(term)));
  },
  async promotionCounts({ q = '' } = {}) {
    const all = await mock.promotions({ q });
    const out = { ALL: all.length, COUPON: all.filter((p) => p.requiresCoupon).length };
    for (const st of ['RUNNING', 'SCHEDULED', 'ENDED', 'INACTIVE']) out[st] = all.filter((p) => p.status === st).length;
    return out;
  },
  async savePromotion(input) {
    await delay(340);
    if (!input.name?.trim()) throw fail('INVALID_PROMOTION', 'Enter a name.');
    if (input.discountType === 'FIXED_PRICE' && input.scope === 'BASKET') throw fail('INVALID_PROMOTION', 'A fixed price applies to lines, not baskets.');
    if (input.discountType === 'PERCENT_OFF' && !(Number(input.discountValue) > 0 && Number(input.discountValue) <= 100)) throw fail('INVALID_PROMOTION', 'A percentage is between 0 and 100.');
    if (input.discountType !== 'PERCENT_OFF' && !MONEY.test(String(input.discountValue ?? ''))) throw fail('INVALID_AMOUNT', 'Enter an amount like 25.00.');
    if (input.endsAt && Date.parse(input.startsAt) >= Date.parse(input.endsAt)) throw fail('INVALID_DATE_RANGE', 'The start must be before the end.');
    if (input.audience === 'GROUPS' && !input.groupIds?.length) throw fail('INVALID_PROMOTION', 'Choose at least one customer group.');
    const body = { ...input, name: input.name.trim(), groupIds: input.audience === 'GROUPS' ? input.groupIds : [] };
    if (input.id) Object.assign(promotions.find((p) => p.id === input.id), body);
    else promotions.unshift({ ...body, id: mockId('0804', 900 + promotions.length), coupons: [], targets: body.targets ?? [] });
  },
  async setPromotionActive(id, isActive) {
    await delay(240);
    promotions.find((p) => p.id === id).isActive = isActive;
  },

  // ---------------------------------------------------------------- preview
  /**
   * Price one line the way the API does: agreed price, account list, group list, Trade,
   * Retail; the highest quantity break; then the cheapest eligible LINE promotion
   * (never on agreed prices or account lists). Basket offers are left to checkout.
   */
  async preview({ accountId, productId, quantity = 1 }) {
    await delay(220);
    const p = product(productId);
    if (!p) return null;
    const qty = Math.max(1, Number(quantity) || 1);
    const acc = accountId ? party(accountId) : null;
    const own = accounts.find((a) => a.accountId === accountId);
    const group = accountId ? groupOf(accountId) : null;
    const agreedRow = agreed
      .filter((a) => a.accountId === accountId && a.productId === productId && a.minQuantity <= qty && Date.parse(a.validFrom) <= MOCK_NOW && (!a.validTo || Date.parse(a.validTo) > MOCK_NOW))
      .sort((a, b) => b.minQuantity - a.minQuantity)[0];
    let source;
    let base;
    if (agreedRow) {
      source = { kind: 'ACCOUNT_OVERRIDE', label: 'Agreed price' };
      base = agreedRow;
    } else {
      const candidates = [
        own?.priceListId && { kind: 'ACCOUNT_LIST', listId: own.priceListId },
        group?.priceListId && { kind: 'GROUP_LIST', listId: group.priceListId },
        acc?.type === 'TRADE' && { kind: 'TRADE_LIST', listId: lists[1].id },
        { kind: 'RETAIL_LIST', listId: lists[0].id },
      ].filter(Boolean);
      for (const c of candidates) {
        const row = breakPrice(c.listId, productId, qty);
        if (row) {
          source = { kind: c.kind, label: lists.find((l) => l.id === c.listId).name };
          base = row;
          break;
        }
      }
    }
    if (!base) return { product: { sku: p.sku, name: p.name }, status: 'NO_PRICE' };
    let unit = pennies(base.unitPrice);
    let promotion = null;
    if (!['ACCOUNT_OVERRIDE', 'ACCOUNT_LIST'].includes(source.kind)) {
      const audienceOk = (pr) => pr.audience === 'EVERYONE' || (pr.audience === 'TRADE' && acc?.type === 'TRADE') || (pr.audience === 'RETAIL' && acc?.type !== 'TRADE') || (pr.audience === 'GROUPS' && group && pr.groupIds.includes(group.id));
      const targetOk = (pr) => pr.appliesToAllProducts || pr.targets.some((t) => !t.exclude && t.kind === 'CATEGORY' && t.name === p.category);
      for (const pr of promotions.filter((x) => x.scope === 'LINE' && !x.requiresCoupon && promotionStatus(x) === 'RUNNING' && audienceOk(x) && targetOk(x) && qty >= (x.minQuantity ?? 1))) {
        const v = pr.discountType === 'PERCENT_OFF' ? Math.round((pennies(base.unitPrice) * (100 - Number(pr.discountValue))) / 100) : pr.discountType === 'AMOUNT_OFF' ? Math.max(0, pennies(base.unitPrice) - pennies(pr.discountValue)) : pennies(pr.discountValue);
        if (v < unit) {
          unit = v;
          promotion = { id: pr.id, name: pr.name };
        }
      }
    }
    const unitNet = fromPennies(unit);
    return {
      product: { sku: p.sku, name: p.name },
      status: 'PRICED',
      source,
      breakQuantity: base.minQuantity,
      basePrice: pair(base.unitPrice),
      unitPrice: pair(unitNet),
      promotion,
      lineTotal: pair(fromPennies(unit * qty)),
      quantity: qty,
    };
  },
};

// ---------------------------------------------------------------------------- live

const base = '/admin/pricing';
const notYet = (module) => async () => {
  throw new ApiNotAvailableError({ module, phase: 'Phase 3 follow-up' });
};
/** List prices are ex VAT; the API gives VAT-inclusive figures only in a preview. */
const netOnly = (net) => ({ net, gross: null });
const isoOrNull = (value) => value || null;

function agreedStatus(a) {
  if (a.current) return 'ACTIVE';
  return a.validFrom && Date.parse(a.validFrom) > Date.now() ? 'SCHEDULED' : 'EXPIRED';
}

/** The API's promotion with the form's `groupIds`. */
function fromPromotion(p) {
  return { ...p, groups: p.groups ?? [], groupIds: (p.groups ?? []).map((g) => g.id) };
}

/** Fields the promotion endpoints accept; blank form values become null. */
function promotionBody(input) {
  const blank = (v) => (v === '' || v === undefined ? null : v);
  return {
    name: input.name?.trim(),
    label: input.label || undefined,
    description: input.description || undefined,
    scope: input.scope,
    discountType: input.discountType,
    discountValue: String(input.discountValue ?? '').trim(),
    audience: input.audience,
    groupIds: input.audience === 'GROUPS' ? input.groupIds ?? [] : [],
    requiresCoupon: Boolean(input.requiresCoupon),
    appliesToAllProducts: Boolean(input.appliesToAllProducts),
    targets: (input.targets ?? []).map(({ kind, id, exclude }) => ({ kind, id, exclude: Boolean(exclude) })),
    minQuantity: input.scope === 'LINE' ? blank(input.minQuantity) && Number(input.minQuantity) : null,
    minSubtotal: input.scope === 'BASKET' ? blank(input.minSubtotal) : null,
    startsAt: blank(input.startsAt),
    endsAt: blank(input.endsAt),
    isActive: input.isActive ?? true,
  };
}

async function allPromotions() {
  return (await collectPages(`${base}/promotions`, {}, { pageSize: 100 })).map(fromPromotion);
}

/** Every price row of a list, merged per product (the API pages by price row). */
async function listItems(listId, params = {}) {
  const byProduct = new Map();
  for (let page = 1; page <= 25; page += 1) {
    const data = await apiRequest(`${base}/price-lists/${listId}/prices${toQuery({ ...params, page, pageSize: 200 })}`);
    for (const item of data.items) {
      const row = byProduct.get(item.productId) ?? { product: { id: item.productId, sku: item.sku, name: item.name, status: item.productStatus }, breaks: [] };
      row.breaks.push(...item.prices.map((x) => ({ minQuantity: x.minQuantity, unitPrice: netOnly(x.unitPrice) })));
      byProduct.set(item.productId, row);
    }
    if (data.items.length === 0 || page * data.pageSize >= data.total) break;
  }
  return [...byProduct.values()].map((r) => ({ ...r, breaks: r.breaks.sort((a, b) => a.minQuantity - b.minQuantity) }));
}

const live = {
  async summary() {
    const [lists, groupRows, running, scheduled, counts] = await Promise.all([
      apiRequest(`${base}/price-lists`),
      apiRequest(`${base}/customer-groups`),
      countOf(`${base}/promotions`, { status: 'RUNNING' }),
      countOf(`${base}/promotions`, { status: 'SCHEDULED' }),
      summaryOf('pricing'),
    ]);
    return {
      lists: lists.filter((l) => l.isActive).length,
      customLists: lists.filter((l) => l.kind === 'CUSTOM').length,
      groups: groupRows.length,
      accountsWithPricing: counts?.accountsWithOwnPricing ?? null,
      agreedPrices: counts?.agreedPrices ?? null,
      breaks: counts?.quantityBreaks ?? null,
      running,
      scheduled,
      coupons: counts?.coupons ?? null,
    };
  },

  // ---------------------------------------------------------------- price lists
  async priceLists() {
    return (await apiRequest(`${base}/price-lists`)).map((l) => ({ ...l, breakCount: null }));
  },
  async listPrices(listId, { q = '' } = {}) {
    const term = q.trim().toLowerCase();
    const rows = await listItems(listId);
    return rows.filter((r) => !term || `${r.product.sku} ${r.product.name}`.toLowerCase().includes(term));
  },
  setPrice: (listId, { productId, minQuantity = 1, unitPrice }) =>
    apiRequest(`${base}/price-lists/${listId}/prices`, { method: 'PUT', body: { prices: [{ productId, minQuantity: Number(minQuantity), unitPrice: String(unitPrice).trim() }] } }),
  removePrice: (listId, { productId, minQuantity }) =>
    apiRequest(`${base}/price-lists/${listId}/prices/remove`, { method: 'POST', body: { items: [{ productId, minQuantity }] } }),
  createList: ({ name, description }) =>
    apiRequest(`${base}/price-lists`, { method: 'POST', body: { name: name?.trim(), description: description || undefined } }),
  setListActive: (id, isActive) => apiRequest(`${base}/price-lists/${id}`, { method: 'PATCH', body: { isActive } }),
  deleteList: (id) => apiRequest(`${base}/price-lists/${id}`, { method: 'DELETE' }),
  /** Both list prices for a quantity. */
  async compare({ productId, quantity = 1 }) {
    const [data, item] = await Promise.all([apiRequest(`${base}/products/${productId}`), apiRequest(`/admin/catalogue/products/${productId}`)]);
    const qty = Math.max(1, Number(quantity) || 1);
    const side = (kind) => {
      const row = (data.priceLists.find((l) => l.priceList.kind === kind)?.prices ?? []).filter((p) => p.minQuantity <= qty).sort((a, b) => b.minQuantity - a.minQuantity)[0];
      return row ? { ...netOnly(row.unitPrice), breakQuantity: row.minQuantity } : null;
    };
    return { product: { id: item.id, sku: item.sku, name: item.name, imageUrl: mediaUrl(item.images?.[0]?.url) }, retail: side('RETAIL'), trade: side('TRADE') };
  },
  async products(q = '') {
    const { data } = await apiRequest(`/admin/catalogue/products${toQuery({ q: q || undefined, limit: 10 })}`, { withMeta: true });
    return (data ?? []).map(({ id, sku, name }) => ({ id, sku, name }));
  },

  // ---------------------------------------------------------------- customer groups
  async groups() {
    return (await apiRequest(`${base}/customer-groups`)).map((g) => ({ ...g, priceListId: g.priceList?.id ?? null }));
  },
  async group(id) {
    const g = await apiRequest(`${base}/customer-groups/${id}`);
    return { ...g, priceListId: g.priceList?.id ?? null, members: (g.members ?? []).map((m) => ({ ...m, code: null })) };
  },
  saveGroup: ({ id, name, description, priceListId }) => {
    const body = { name: name?.trim(), description: description || null, priceListId: priceListId || null };
    if (id) return apiRequest(`${base}/customer-groups/${id}`, { method: 'PATCH', body });
    return apiRequest(`${base}/customer-groups`, { method: 'POST', body: { ...body, description: description || undefined } });
  },
  addMember: (groupId, accountId) => apiRequest(`${base}/customer-groups/${groupId}/members/${accountId}`, { method: 'PUT' }),
  removeMember: (groupId, accountId) => apiRequest(`${base}/customer-groups/${groupId}/members/${accountId}`, { method: 'DELETE' }),

  // ---------------------------------------------------------------- account pricing (27)
  // No endpoint lists the accounts that have personal pricing (docs/backend-review.md).
  accounts: notYet('Customer pricing list'),
  /** Active customer accounts for pickers (first 500). */
  async allAccounts() {
    const out = [];
    let cursor;
    for (let page = 0; page < 5; page += 1) {
      const { data, meta } = await apiRequest(`/admin/customer-accounts${toQuery({ limit: 100, cursor })}`, { withMeta: true });
      for (const a of data ?? []) if (a.accountStatus !== 'CLOSED') out.push({ id: a.id, code: null, name: a.company?.tradingName ?? a.company?.legalName ?? a.name, type: a.accountType === 'TRADE' ? 'TRADE' : 'REGULAR' });
      cursor = meta?.nextCursor;
      if (!cursor) break;
    }
    return out;
  },
  async account(accountId) {
    const [d, lists] = await Promise.all([apiRequest(`${base}/accounts/${accountId}`), apiRequest(`${base}/price-lists`)]);
    const listOf = (id) => lists.find((l) => l.id === id) ?? null;
    return {
      id: d.account.id,
      code: null,
      name: d.account.name,
      type: d.account.accountType === 'TRADE' ? 'TRADE' : 'REGULAR',
      accountPricingApplies: d.accountPricingApplies,
      priceList: d.priceList ?? null,
      group: d.customerGroup ? { id: d.customerGroup.id, name: d.customerGroup.name, priceList: listOf(d.customerGroup.priceListId) } : null,
      agreedPrices: (d.agreedPrices ?? []).map((a) => ({ ...a, product: { id: a.productId, sku: a.sku, name: a.name }, unitPrice: netOnly(a.unitPrice), status: agreedStatus(a) })),
    };
  },
  setAccountList: (accountId, priceListId) => apiRequest(`${base}/accounts/${accountId}/price-list`, { method: 'PUT', body: { priceListId: priceListId || null } }),
  addAgreed: (accountId, { productId, minQuantity = 1, unitPrice, validFrom, validTo, note }) =>
    apiRequest(`${base}/accounts/${accountId}/agreed-prices`, {
      method: 'POST',
      body: { productId: productId || undefined, minQuantity: Number(minQuantity), unitPrice: String(unitPrice ?? '').trim(), validFrom: isoOrNull(validFrom) ?? undefined, validTo: isoOrNull(validTo), note: note || undefined },
    }),
  removeAgreed: (id) => apiRequest(`${base}/agreed-prices/${id}`, { method: 'DELETE' }),

  // ---------------------------------------------------------------- promotions
  async promotions({ tab = 'ALL', q = '' } = {}) {
    const term = q.trim().toLowerCase();
    const rows = ['RUNNING', 'SCHEDULED', 'ENDED', 'INACTIVE'].includes(tab) ? (await collectPages(`${base}/promotions`, { status: tab })).map(fromPromotion) : await allPromotions();
    return rows.filter((p) => (tab !== 'COUPON' || p.requiresCoupon) && (!term || p.name.toLowerCase().includes(term)));
  },
  async promotionCounts({ q = '' } = {}) {
    const all = await live.promotions({ q });
    const out = { ALL: all.length, COUPON: all.filter((p) => p.requiresCoupon).length };
    for (const st of ['RUNNING', 'SCHEDULED', 'ENDED', 'INACTIVE']) out[st] = all.filter((p) => p.status === st).length;
    return out;
  },
  savePromotion: (input) => {
    const body = promotionBody(input);
    if (input.id) return apiRequest(`${base}/promotions/${input.id}`, { method: 'PATCH', body });
    return apiRequest(`${base}/promotions`, { method: 'POST', body });
  },
  setPromotionActive: (id, isActive) => apiRequest(`${base}/promotions/${id}`, { method: 'PATCH', body: { isActive } }),

  // ---------------------------------------------------------------- preview
  async preview({ accountId, productId, quantity = 1 }) {
    const qty = Math.max(1, Math.trunc(Number(quantity) || 1));
    const result = await apiRequest(`${base}/preview`, { method: 'POST', body: { accountId: accountId || undefined, lines: [{ productId, quantity: qty }] } });
    const line = result.lines[0];
    if (line.status !== 'PRICED') return { product: { sku: line.sku, name: line.name }, status: 'NO_PRICE', reason: line.reason ?? null, quantity: qty };
    return {
      product: { sku: line.sku, name: line.name },
      status: 'PRICED',
      source: { kind: line.priceSource.type, label: line.priceSource.priceListName ?? '' },
      breakQuantity: line.quantityBreak?.minQuantity ?? 1,
      basePrice: line.listUnitPrice,
      unitPrice: line.unitPrice,
      promotion: line.promotion ? { id: line.promotion.id, name: line.promotion.name } : null,
      lineTotal: line.total,
      quantity: qty,
    };
  },
};

/** Pricing: backend Phase 3, live (docs/api/pricing.md). */
export const pricingService = defineService({ module: 'Pricing', phase: 'Phase 3', mock, live });
