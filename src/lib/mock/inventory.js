import { commerceProducts, staffNames } from './commerce';
import { createSeed, mockId } from './seed';

/**
 * Inventory in the backend's shape (BBEW-Backend docs/api/inventory.md): warehouses,
 * on-hand and incoming per warehouse, low-stock levels, adjustments and the immutable
 * movement history. Nothing is reserved (backend rule), so "available" = on hand.
 */
const s = createSeed(20261220);

export const warehouses = [
  { id: mockId('0201', 1), code: 'MAN', name: 'Trafford Park, Manchester', isActive: true, isCollectionPoint: true },
  { id: mockId('0201', 2), code: 'BHM', name: 'Aston Cross, Birmingham', isActive: true, isCollectionPoint: true },
];

export const ADJUSTMENT_REASONS = ['GOODS_RECEIVED', 'FOUND', 'CUSTOMER_RETURN', 'DAMAGED', 'LOST', 'SUPPLIER_RETURN', 'CORRECTION', 'OTHER', 'STOCK_COUNT'];

export const stock = commerceProducts.map((p, i) => {
  const lowStockLevel = s.pick([10, 20, 25, 50, 100]);
  const profile = s.weighted([['HEALTHY', 80], ['LOW', 12], ['OUT', 8]]);
  const total = profile === 'OUT' ? 0 : profile === 'LOW' ? s.int(1, lowStockLevel) : s.int(lowStockLevel + 5, lowStockLevel * 12);
  const man = profile === 'OUT' ? 0 : Math.round(total * s.pick([0.5, 0.6, 0.7, 1]));
  const incoming = profile === 'HEALTHY' ? (s.chance(0.2) ? s.int(20, 300) : 0) : s.chance(0.7) ? s.int(50, 400) : 0;
  return {
    productId: p.id,
    sku: p.sku,
    name: p.name,
    brand: p.brand,
    category: p.category,
    unit: p.unit,
    lowStockLevel,
    incomingExpectedAt: incoming ? s.isoAhead(s.int(-48, 24 * 10)) : null,
    warehouses: [
      { warehouseId: warehouses[0].id, code: 'MAN', onHand: man, incoming: Math.round(incoming * 0.7), bin: `${'ABCDE'[i % 5]}-${String((i * 3) % 24 + 1).padStart(2, '0')}` },
      { warehouseId: warehouses[1].id, code: 'BHM', onHand: total - man, incoming: incoming - Math.round(incoming * 0.7), bin: `${'FGH'[i % 3]}-${String((i * 5) % 18 + 1).padStart(2, '0')}` },
    ],
  };
});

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
    const before = Math.max(0, st.warehouses[0].onHand - change);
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
