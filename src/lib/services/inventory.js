import { ApiError, ApiNotAvailableError } from '@/lib/api/errors';
import { apiRequest, toQuery } from '@/lib/api/http';
import { delay } from '@/lib/mock/delay';
import { adjustments, movements, nextAdjustmentSeq, stock, warehouses } from '@/lib/mock/inventory';
import { MOCK_NOW, mockId } from '@/lib/mock/seed';

import { collectPages, countOf, LIVE_LIST_LIMIT, staffNameLookup } from './live';
import { defineService } from './service';

export { ADJUSTMENT_REASONS } from '@/lib/mock/inventory';
/** Movement types (backend inventory movements). Adjustments carry their reason too. */
export const MOVEMENT_TYPES = ['ADJUSTMENT', 'TRANSFER_OUT', 'TRANSFER_IN', 'INCOMING', 'ORDER_PLACED', 'ORDER_CANCELLED'];

/** Movement tabs (design 130): direction, or a group of types. */
export const MOVEMENT_TABS = {
  IN: (m) => m.onHandChange > 0,
  OUT: (m) => m.onHandChange < 0,
  ADJUSTMENT: (m) => m.type === 'ADJUSTMENT',
  TRANSFER: (m) => m.type.startsWith('TRANSFER'),
  ORDER: (m) => m.type.startsWith('ORDER'),
  INCOMING: (m) => m.type === 'INCOMING',
};
/** Reasons and the sign of their change (backend docs/api/inventory.md). */
export const REASON_SIGN = { GOODS_RECEIVED: 1, FOUND: 1, CUSTOMER_RETURN: 1, DAMAGED: -1, LOST: -1, SUPPLIER_RETURN: -1, CORRECTION: 0, OTHER: 0, STOCK_COUNT: null };
export const STOCK_STATUSES = ['IN_STOCK', 'LOW_STOCK', 'OUT_OF_STOCK'];
const ACTOR = 'Eleanor Wright';
const now = () => new Date(MOCK_NOW).toISOString();

const alertState = new Map(); // productId → { state: 'ACKNOWLEDGED', by, at }

function totals(st, warehouseId) {
  const rows = warehouseId ? st.warehouses.filter((w) => w.warehouseId === warehouseId) : st.warehouses;
  const onHand = rows.reduce((n, w) => n + w.onHand, 0);
  const incoming = rows.reduce((n, w) => n + w.incoming, 0);
  const status = onHand === 0 ? 'OUT_OF_STOCK' : st.lowStockLevel !== null && onHand <= st.lowStockLevel ? 'LOW_STOCK' : 'IN_STOCK';
  return { ...structuredClone(st), id: st.productId, onHand, available: onHand, incoming, status };
}

function alertsFor() {
  const list = [];
  for (const st of stock) {
    const t = totals(st);
    const overdue = t.incoming > 0 && st.incomingExpectedAt && Date.parse(st.incomingExpectedAt) < MOCK_NOW;
    const condition = t.status === 'OUT_OF_STOCK' ? 'OUT_OF_STOCK' : t.status === 'LOW_STOCK' ? 'LOW_STOCK' : overdue ? 'OVERDUE_INCOMING' : null;
    if (!condition) continue;
    const ack = alertState.get(st.productId);
    list.push({
      id: st.productId,
      reference: `ALT-2026-${st.sku.replace(/\D/g, '').slice(-4).padStart(4, '0')}`,
      productId: st.productId,
      sku: st.sku,
      name: st.name,
      condition,
      severity: condition === 'OUT_OF_STOCK' ? 'CRITICAL' : condition === 'OVERDUE_INCOMING' ? 'WARNING' : 'WARNING',
      onHand: t.onHand,
      lowStockLevel: st.lowStockLevel,
      incoming: t.incoming,
      incomingExpectedAt: st.incomingExpectedAt,
      state: ack?.state ?? 'OPEN',
      acknowledgedBy: ack?.by ?? null,
      acknowledgedAt: ack?.at ?? null,
    });
  }
  return list;
}

const matches = (q, ...fields) => !q || fields.filter(Boolean).join(' ').toLowerCase().includes(q.trim().toLowerCase());

const mock = {
  async warehouses() {
    await delay(120);
    return structuredClone(warehouses);
  },
  /** @param {{ tab?: string, q?: string, filters?: { warehouseId?: string, category?: string } }} [query] */
  async listStock({ tab = 'ALL', q = '', filters = {} } = {}) {
    await delay(300);
    const wh = filters.warehouseId && filters.warehouseId !== 'ALL' ? filters.warehouseId : undefined;
    return stock
      .map((st) => totals(st, wh))
      .filter((t) => tab === 'ALL' || t.status === tab)
      .filter((t) => matches(q, t.sku, t.name, t.brand))
      .filter((t) => !filters.category || filters.category === 'ALL' || t.category === filters.category);
  },
  async stockCounts({ q = '', filters = {} } = {}) {
    const all = await mock.listStock({ q, filters });
    return { ALL: all.length, ...Object.fromEntries(STOCK_STATUSES.map((s) => [s, all.filter((t) => t.status === s).length])) };
  },
  async getStock(productId) {
    await delay(200);
    const st = stock.find((x) => x.productId === productId);
    if (!st) throw new ApiError({ code: 'NOT_FOUND', message: 'That product has no stock record.', status: 404 });
    return { ...totals(st), movements: structuredClone(movements.filter((m) => m.productId === productId).slice(0, 10)) };
  },
  async summary() {
    await delay(260);
    const all = stock.map((st) => totals(st));
    const alerts = alertsFor();
    return {
      products: all.length,
      onHand: all.reduce((n, t) => n + t.onHand, 0),
      incoming: all.reduce((n, t) => n + t.incoming, 0),
      inStock: all.filter((t) => t.status === 'IN_STOCK').length,
      low: all.filter((t) => t.status === 'LOW_STOCK').length,
      out: all.filter((t) => t.status === 'OUT_OF_STOCK').length,
      openAlerts: alerts.filter((a) => a.state === 'OPEN').length,
      overdueIncoming: alerts.filter((a) => a.condition === 'OVERDUE_INCOMING').length,
      adjustments30d: adjustments.filter((a) => MOCK_NOW - Date.parse(a.createdAt) < 30 * 86400000).length,
      warehouses: warehouses.map((w) => ({ ...w, onHand: stock.reduce((n, st) => n + (st.warehouses.find((x) => x.warehouseId === w.id)?.onHand ?? 0), 0) })),
      byCategory: Object.entries(all.reduce((acc, t) => ({ ...acc, [t.category]: (acc[t.category] ?? 0) + t.onHand }), {})).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value),
    };
  },
  async listAdjustments({ tab = 'ALL', q = '' } = {}) {
    await delay(280);
    return structuredClone(adjustments.filter((a) => tab === 'ALL' || a.reason === tab).filter((a) => matches(q, a.reference, a.note, a.createdBy, ...a.lines.map((l) => `${l.sku} ${l.name}`))));
  },
  /**
   * Adjust stock (applies at once). Stock never goes below zero: the whole request is
   * refused with INSUFFICIENT_STOCK if any line would.
   */
  async adjust({ warehouseId, reason, note, items }) {
    await delay(420);
    const wh = warehouses.find((w) => w.id === warehouseId);
    if (['CORRECTION', 'OTHER'].includes(reason) && !note?.trim()) throw new ApiError({ code: 'VALIDATION_FAILED', message: 'A note is required for this reason.', status: 400 });
    const planned = items.map((item) => {
      const st = stock.find((x) => x.productId === item.productId);
      const row = st.warehouses.find((w) => w.warehouseId === warehouseId);
      const change = reason === 'STOCK_COUNT' ? item.countedQuantity - row.onHand : item.change;
      return { st, row, change };
    });
    const short = planned.filter((p) => p.row.onHand + p.change < 0);
    if (short.length) throw new ApiError({ code: 'INSUFFICIENT_STOCK', message: `Not enough stock of ${short.map((p) => p.st.sku).join(', ')} at ${wh.code}.`, status: 409 });
    const seq = nextAdjustmentSeq();
    const reference = `ADJ-${String(seq).padStart(6, '0')}`;
    const lines = planned.map(({ st, row, change }) => {
      const before = row.onHand;
      row.onHand += change;
      if (reason === 'GOODS_RECEIVED') row.incoming = Math.max(0, row.incoming - change);
      movements.unshift({ id: mockId('0203', seq * 10 + movements.length), reference: `MOV-${String(seq * 10).padStart(7, '0')}`, type: 'ADJUSTMENT', reason, productId: st.productId, sku: st.sku, name: st.name, warehouseCode: wh.code, onHandBefore: before, onHandChange: change, onHandAfter: row.onHand, incomingChange: 0, adjustmentReference: reference, note, at: now(), by: ACTOR });
      return { productId: st.productId, sku: st.sku, name: st.name, quantityBefore: before, change, quantityAfter: row.onHand };
    });
    const adjustment = { id: mockId('0202', seq), reference, reason, source: 'MANUAL', warehouseId, warehouseCode: wh.code, toWarehouseCode: null, note: note || null, createdAt: now(), createdBy: ACTOR, itemCount: lines.length, lines };
    adjustments.unshift(adjustment);
    return structuredClone(adjustment);
  },
  /** Move stock between warehouses: one TRANSFER adjustment, out of one and into the other. */
  async transfer({ fromWarehouseId, toWarehouseId, items, note }) {
    await delay(420);
    const from = warehouses.find((w) => w.id === fromWarehouseId);
    const to = warehouses.find((w) => w.id === toWarehouseId);
    const planned = items.map((item) => {
      const st = stock.find((x) => x.productId === item.productId);
      return { st, out: st.warehouses.find((w) => w.warehouseId === fromWarehouseId), into: st.warehouses.find((w) => w.warehouseId === toWarehouseId), quantity: item.quantity };
    });
    const short = planned.filter((p) => p.out.onHand < p.quantity);
    if (short.length) throw new ApiError({ code: 'INSUFFICIENT_STOCK', message: `Not enough stock of ${short.map((p) => p.st.sku).join(', ')} at ${from.code}.`, status: 409 });
    const seq = nextAdjustmentSeq();
    const reference = `ADJ-${String(seq).padStart(6, '0')}`;
    const lines = planned.map(({ st, out, into, quantity }) => {
      const before = out.onHand;
      out.onHand -= quantity;
      into.onHand += quantity;
      movements.unshift({ id: mockId('0203', seq * 10 + movements.length), reference: `MOV-${String(seq * 10 + 1).padStart(7, '0')}`, type: 'TRANSFER_OUT', reason: null, productId: st.productId, sku: st.sku, name: st.name, warehouseCode: from.code, onHandBefore: before, onHandChange: -quantity, onHandAfter: out.onHand, incomingChange: 0, adjustmentReference: reference, note, at: now(), by: ACTOR });
      movements.unshift({ id: mockId('0203', seq * 10 + movements.length), reference: `MOV-${String(seq * 10 + 2).padStart(7, '0')}`, type: 'TRANSFER_IN', reason: null, productId: st.productId, sku: st.sku, name: st.name, warehouseCode: to.code, onHandBefore: into.onHand - quantity, onHandChange: quantity, onHandAfter: into.onHand, incomingChange: 0, adjustmentReference: reference, note, at: now(), by: ACTOR });
      return { productId: st.productId, sku: st.sku, name: st.name, quantityBefore: before, change: -quantity, quantityAfter: out.onHand };
    });
    const adjustment = { id: mockId('0202', seq), reference, reason: 'TRANSFER', source: 'MANUAL', warehouseId: fromWarehouseId, warehouseCode: from.code, toWarehouseCode: to.code, note: note || null, createdAt: now(), createdBy: ACTOR, itemCount: lines.length, lines };
    adjustments.unshift(adjustment);
    return structuredClone(adjustment);
  },
  async setThreshold(productId, lowStockLevel) {
    await delay(250);
    const st = stock.find((x) => x.productId === productId);
    st.lowStockLevel = lowStockLevel;
    return totals(st);
  },
  async setIncoming(productId, warehouseId, incoming, expectedAt) {
    await delay(250);
    const st = stock.find((x) => x.productId === productId);
    st.warehouses.find((w) => w.warehouseId === warehouseId).incoming = incoming;
    if (expectedAt) st.incomingExpectedAt = expectedAt;
    return totals(st);
  },
  async listMovements({ tab = 'ALL', q = '' } = {}) {
    await delay(280);
    return structuredClone(movements.filter((m) => tab === 'ALL' || MOVEMENT_TABS[tab]?.(m)).filter((m) => matches(q, m.reference, m.sku, m.name, m.adjustmentReference, m.note, m.by)).slice(0, 200));
  },
  async listAlerts({ tab = 'OPEN', q = '' } = {}) {
    await delay(260);
    return alertsFor().filter((a) => tab === 'ALL' || a.state === tab || a.condition === tab).filter((a) => matches(q, a.reference, a.sku, a.name));
  },
  async alertCounts({ q = '' } = {}) {
    const all = alertsFor().filter((a) => matches(q, a.reference, a.sku, a.name));
    return { ALL: all.length, OPEN: all.filter((a) => a.state === 'OPEN').length, ACKNOWLEDGED: all.filter((a) => a.state === 'ACKNOWLEDGED').length, OUT_OF_STOCK: all.filter((a) => a.condition === 'OUT_OF_STOCK').length, LOW_STOCK: all.filter((a) => a.condition === 'LOW_STOCK').length, OVERDUE_INCOMING: all.filter((a) => a.condition === 'OVERDUE_INCOMING').length };
  },
  /** Acknowledging does not fix the stock condition (design 131). */
  async acknowledge(productId) {
    await delay(220);
    alertState.set(productId, { state: 'ACKNOWLEDGED', by: ACTOR, at: now() });
  },
  async exportStock() {
    return mock.listStock({});
  },
};

// ------------------------------------------------------------------------------- Live

const base = '/admin/inventory';

const notYet = (module) => async () => {
  throw new ApiNotAvailableError({ module, phase: 'Phase 4 follow-up' });
};

const fromWarehouse = (w) => ({ ...w, isActive: w.isActive ?? true });

/** A stock row from the API, in the screens' shape. Nothing is reserved, so available = on hand. */
function fromStock(t) {
  return {
    id: t.productId ?? t.product?.id,
    productId: t.productId ?? t.product?.id,
    sku: t.sku ?? t.product?.sku,
    name: t.name ?? t.product?.name,
    productStatus: t.productStatus ?? t.product?.status ?? null,
    brand: null,
    category: null,
    unit: null,
    onHand: t.onHand,
    available: t.onHand,
    incoming: t.incoming,
    incomingExpectedAt: null,
    lowStockLevel: t.lowStockLevel,
    status: t.status,
    warehouses: t.warehouses.map((w) => ({ warehouseId: w.warehouse.id, code: w.warehouse.code, name: w.warehouse.name, isActive: w.warehouse.isActive, onHand: w.onHand, incoming: w.incoming, bin: null })),
  };
}

function fromMovement(m, names) {
  return {
    id: m.id,
    reference: `MOV-${m.id.slice(0, 8).toUpperCase()}`,
    type: m.type,
    reason: m.adjustment?.reason ?? null,
    productId: m.productId,
    sku: m.sku,
    name: m.name,
    warehouseCode: m.warehouse?.code ?? '—',
    onHandChange: m.onHandChange,
    onHandAfter: m.onHandAfter,
    onHandBefore: m.onHandAfter - m.onHandChange,
    incomingChange: m.incomingChange,
    adjustmentReference: m.adjustment?.reference ?? (m.orderId ? 'Order' : null),
    adjustmentId: m.adjustment?.id ?? null,
    orderId: m.orderId,
    note: m.note,
    at: m.createdAt,
    by: m.actorUserId ? (names.get(m.actorUserId) ?? 'Staff member') : 'System',
  };
}

function fromAdjustment(a, names) {
  return {
    id: a.id,
    reference: a.reference,
    reason: a.reason,
    source: a.source,
    warehouseId: a.warehouse?.id ?? null,
    warehouseCode: a.warehouse?.code ?? '—',
    toWarehouseCode: a.toWarehouse?.code ?? null,
    note: a.note,
    fileName: a.fileName,
    createdAt: a.createdAt,
    createdBy: names.get(a.createdById) ?? 'Staff member',
    itemCount: a.itemCount,
    lines: a.items ?? null,
  };
}

/** Low and out-of-stock products as alerts. The API keeps no alert records (inventory_alerts:VIEW is an email). */
const toAlert = (t) => ({
  id: t.productId,
  reference: `ALT-${t.sku}`,
  productId: t.productId,
  sku: t.sku,
  name: t.name,
  condition: t.status,
  severity: t.status === 'OUT_OF_STOCK' ? 'CRITICAL' : 'WARNING',
  onHand: t.onHand,
  lowStockLevel: t.lowStockLevel,
  incoming: t.incoming,
  incomingExpectedAt: null,
  state: 'OPEN',
  acknowledgedBy: null,
  acknowledgedAt: null,
});

async function movementsPage({ productId, type } = {}) {
  const items = [];
  let cursor;
  while (items.length < LIVE_LIST_LIMIT) {
    const { data, meta } = await apiRequest(`${base}/movements${toQuery({ productId, type, cursor, limit: 200 })}`, { withMeta: true });
    items.push(...(data ?? []));
    cursor = meta?.nextCursor;
    if (!cursor) break;
  }
  return items;
}

const live = {
  async warehouses() {
    const data = await apiRequest(`${base}/warehouses`);
    return (Array.isArray(data) ? data : data.items).map(fromWarehouse);
  },
  async listStock({ tab = 'ALL', q = '', filters = {} } = {}) {
    const rows = await collectPages(`${base}/stock`, { q: q.trim() || undefined, status: tab, warehouseId: filters.warehouseId });
    return rows.map(fromStock);
  },
  async stockCounts({ q = '', filters = {} } = {}) {
    const params = { q: q.trim() || undefined, warehouseId: filters.warehouseId };
    const [all, ...by] = await Promise.all([undefined, ...STOCK_STATUSES].map((status) => countOf(`${base}/stock`, { ...params, status })));
    return { ALL: all, ...Object.fromEntries(STOCK_STATUSES.map((st, i) => [st, by[i]])) };
  },
  async getStock(productId) {
    const [t, names] = await Promise.all([apiRequest(`${base}/stock/${productId}`), staffNameLookup()]);
    return { ...fromStock(t), movements: (t.recentMovements ?? []).map((m) => fromMovement(m, names)) };
  },
  /** Quantities add up here (they are counts, not money); per-category totals need product categories on the stock rows. */
  async summary() {
    const [rows, warehouses, low, out] = await Promise.all([collectPages(`${base}/stock`), live.warehouses(), countOf(`${base}/stock`, { status: 'LOW_STOCK' }), countOf(`${base}/stock`, { status: 'OUT_OF_STOCK' })]);
    const all = rows.map(fromStock);
    const total = await countOf(`${base}/stock`);
    return {
      products: total,
      onHand: all.reduce((n, t) => n + t.onHand, 0),
      incoming: all.reduce((n, t) => n + t.incoming, 0),
      inStock: total - low - out,
      low,
      out,
      openAlerts: low + out,
      overdueIncoming: null,
      adjustments30d: null,
      warehouses: warehouses.map((w) => ({ ...w, onHand: all.reduce((n, t) => n + (t.warehouses.find((x) => x.warehouseId === w.id)?.onHand ?? 0), 0) })),
      byCategory: [],
    };
  },
  async listAdjustments({ tab = 'ALL', q = '' } = {}) {
    const [rows, names] = await Promise.all([collectPages(`${base}/adjustments`, { reason: tab }), staffNameLookup()]);
    return rows.map((a) => fromAdjustment(a, names)).filter((a) => matches(q, a.reference, a.note, a.createdBy, ...(a.lines ?? []).map((l) => `${l.sku} ${l.name}`)));
  },
  async adjust({ warehouseId, reason, note, items }) {
    const [a, names] = await Promise.all([apiRequest(`${base}/adjustments`, { method: 'POST', body: { warehouseId, reason, ...(note ? { note } : {}), items } }), staffNameLookup()]);
    return fromAdjustment(a, names);
  },
  async transfer({ fromWarehouseId, toWarehouseId, items, note }) {
    const [a, names] = await Promise.all([apiRequest(`${base}/transfers`, { method: 'POST', body: { fromWarehouseId, toWarehouseId, ...(note ? { note } : {}), items } }), staffNameLookup()]);
    return fromAdjustment(a, names);
  },
  /** Low-stock level for the total across active warehouses (null removes it). */
  async setThreshold(productId, lowStockLevel) {
    await apiRequest(`${base}/thresholds`, { method: 'PUT', body: { items: [{ productId, lowStockLevel }] } });
    return live.getStock(productId);
  },
  async setIncoming(productId, warehouseId, incoming) {
    await apiRequest(`${base}/incoming`, { method: 'PUT', body: { warehouseId, items: [{ productId, incoming }] } });
    return live.getStock(productId);
  },
  async listMovements({ tab = 'ALL', q = '' } = {}) {
    const type = ['ADJUSTMENT', 'INCOMING'].includes(tab) ? tab : undefined;
    const [rows, names] = await Promise.all([movementsPage({ type }), staffNameLookup()]);
    return rows
      .map((m) => fromMovement(m, names))
      .filter((m) => tab === 'ALL' || MOVEMENT_TABS[tab]?.(m))
      .filter((m) => matches(q, m.reference, m.sku, m.name, m.adjustmentReference, m.note, m.by));
  },
  async listAlerts({ tab = 'OPEN', q = '' } = {}) {
    if (tab === 'ACKNOWLEDGED' || tab === 'OVERDUE_INCOMING') return [];
    const statuses = tab === 'OUT_OF_STOCK' || tab === 'LOW_STOCK' ? [tab] : ['OUT_OF_STOCK', 'LOW_STOCK'];
    const rows = (await Promise.all(statuses.map((status) => collectPages(`${base}/stock`, { status })))).flat();
    return rows.map(fromStock).map(toAlert).filter((a) => matches(q, a.reference, a.sku, a.name));
  },
  async alertCounts() {
    const [low, out] = await Promise.all([countOf(`${base}/stock`, { status: 'LOW_STOCK' }), countOf(`${base}/stock`, { status: 'OUT_OF_STOCK' })]);
    return { ALL: low + out, OPEN: low + out, ACKNOWLEDGED: 0, OUT_OF_STOCK: out, LOW_STOCK: low, OVERDUE_INCOMING: 0 };
  },
  acknowledge: notYet('Stock alert acknowledgement'),
  exportStock: () => live.listStock({}),
};

/** Inventory: backend Phase 4, live (docs/api/inventory.md). Alert acknowledgement stays mock. */
export const inventoryService = defineService({ module: 'Inventory', phase: 'Phase 4', mock, live });
