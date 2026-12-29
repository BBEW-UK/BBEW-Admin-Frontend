import { catalogueSeed, productSamples } from './catalogue';
import { staffNames } from './commerce';
import { createSeed, mockId } from './seed';

/**
 * Inventory in the backend's shape (BBEW-Backend docs/api/inventory.md): warehouses,
 * on-hand and incoming per warehouse, low-stock levels, adjustments and the immutable
 * movement history. The products are the sample catalogue's, with the same stock as the
 * product list. `reserved` is a sample figure: the backend reserves nothing (ADR 0016).
 */
const s = createSeed(20261220);

export const warehouses = [
  { id: mockId('0201', 1), code: 'MAN', name: 'Trafford Park, Manchester', isActive: true, isCollectionPoint: true },
  { id: mockId('0201', 2), code: 'BHM', name: 'Aston Cross, Birmingham', isActive: true, isCollectionPoint: true },
];

export const ADJUSTMENT_REASONS = ['GOODS_RECEIVED', 'FOUND', 'CUSTOMER_RETURN', 'DAMAGED', 'LOST', 'SUPPLIER_RETURN', 'CORRECTION', 'OTHER', 'STOCK_COUNT'];

/** The stock record of a catalogue product with this much on hand, split between the warehouses. */
function record(product, { available = 0, reserved = 0, lowStockLevel = null, share = 1, incoming = 0, incomingExpectedAt = null, bins = [null, null] } = {}) {
  const onHand = available + reserved;
  const man = Math.round(onHand * share);
  const manReserved = Math.min(man, Math.round(reserved * share));
  const manIncoming = Math.round(incoming * 0.7);
  return {
    productId: product.id,
    sku: product.sku,
    name: product.name,
    unit: null,
    lowStockLevel,
    incomingExpectedAt,
    warehouses: [
      { warehouseId: warehouses[0].id, code: 'MAN', onHand: man, reserved: manReserved, incoming: manIncoming, bin: bins[0] },
      { warehouseId: warehouses[1].id, code: 'BHM', onHand: onHand - man, reserved: reserved - manReserved, incoming: incoming - manIncoming, bin: bins[1] },
    ],
  };
}

const stock = catalogueSeed().products.map((p, i) => {
  const sample = productSamples[p.sku] ?? {};
  const { available = 0, lowStockLevel = 0 } = sample;
  const short = available <= lowStockLevel;
  const incoming = s.chance(short ? 0.7 : 0.2) ? s.int(20, 300) : 0;
  return record(p, {
    ...sample,
    share: s.pick([0.5, 0.6, 0.7, 1]),
    incoming,
    incomingExpectedAt: incoming ? s.isoAhead(s.int(-48, 24 * 10)) : null,
    bins: [`${'ABCDE'[i % 5]}-${String((i * 3) % 24 + 1).padStart(2, '0')}`, `${'FGH'[i % 3]}-${String((i * 5) % 18 + 1).padStart(2, '0')}`],
  });
});

/** A product's stock record; a product added in this session starts with none. */
export function stockOf(product) {
  let st = stock.find((x) => x.productId === product.id);
  if (!st) {
    st = record(product);
    stock.push(st);
  }
  return st;
}

/** Quantities and status over every warehouse, or one. Low and out of stock go by what is available. */
export function stockTotals(st, warehouseId) {
  const rows = warehouseId ? st.warehouses.filter((w) => w.warehouseId === warehouseId) : st.warehouses;
  const sum = (field) => rows.reduce((n, w) => n + w[field], 0);
  const onHand = sum('onHand');
  const reserved = sum('reserved');
  const available = Math.max(0, onHand - reserved);
  const status = available === 0 ? 'OUT_OF_STOCK' : st.lowStockLevel !== null && available <= st.lowStockLevel ? 'LOW_STOCK' : 'IN_STOCK';
  return { onHand, reserved, available, incoming: sum('incoming'), lowStockLevel: st.lowStockLevel, status };
}

let adjSeq = 0;
export const adjustments = [];
export const movements = [];

for (let i = 0; i < 46; i += 1) {
  const reason = s.weighted([['GOODS_RECEIVED', 10], ['STOCK_COUNT', 4], ['DAMAGED', 3], ['CUSTOMER_RETURN', 3], ['CORRECTION', 2], ['LOST', 1], ['FOUND', 1], ['SUPPLIER_RETURN', 1], ['TRANSFER', 2]]);
  const at = s.isoAgo(s.int(1, 900));
  const by = s.pick(staffNames);
  const items = s.some(stock, s.int(1, 3));
  const wh = s.pick(warehouses);
  adjSeq += 1;
  const reference = `ADJ-${String(adjSeq).padStart(6, '0')}`;
  const lines = items.map((st) => {
    const change = reason === 'TRANSFER' ? -s.int(1, 20) : ['DAMAGED', 'LOST', 'SUPPLIER_RETURN'].includes(reason) ? -s.int(1, 6) : reason === 'CORRECTION' ? s.pick([-2, -1, 1, 3]) : reason === 'STOCK_COUNT' ? s.pick([-3, -1, 0, 2]) : s.int(5, 240);
    const before = Math.max(0, st.warehouses.find((w) => w.warehouseId === wh.id).onHand - change);
    return { productId: st.productId, sku: st.sku, name: st.name, quantityBefore: before, change, quantityAfter: before + change };
  });
  const note = reason === 'GOODS_RECEIVED' ? `PO-2026-${s.int(800, 999)}` : reason === 'CORRECTION' ? 'Miscount at last cycle count' : reason === 'DAMAGED' ? 'Forklift damage in bay 3' : null;
  const to = reason === 'TRANSFER' ? warehouses.find((w) => w.id !== wh.id) : null;
  adjustments.push({ id: mockId('0202', adjSeq), reference, reason, source: 'MANUAL', warehouseId: wh.id, warehouseCode: wh.code, toWarehouseCode: to?.code ?? null, note, createdAt: at, createdBy: by, itemCount: lines.length, lines });
  lines.forEach((l, j) => {
    movements.push({
      id: mockId('0203', adjSeq * 10 + j),
      reference: `MOV-${String(adjSeq * 10 + j).padStart(7, '0')}`,
      type: reason === 'TRANSFER' ? 'TRANSFER_OUT' : 'ADJUSTMENT',
      reason: reason === 'TRANSFER' ? null : reason,
      productId: l.productId,
      sku: l.sku,
      name: l.name,
      warehouseCode: wh.code,
      onHandChange: l.change,
      onHandAfter: l.quantityAfter,
      onHandBefore: l.quantityBefore,
      incomingChange: reason === 'GOODS_RECEIVED' ? -Math.min(l.change, 50) : 0,
      adjustmentReference: reference,
      note,
      at,
      by,
    });
  });
}
adjustments.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
movements.sort((a, b) => b.at.localeCompare(a.at));
export const nextAdjustmentSeq = () => (adjSeq += 1);
