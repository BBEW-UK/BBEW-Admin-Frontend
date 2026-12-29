'use client';

import { useState } from 'react';

import { ActionDialog } from '@/components/screens/ActionDialog';
import { SelectField, TextField } from '@/components/ui/Field';
import { humanize } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { ADJUSTMENT_REASONS, inventoryService, REASON_SIGN } from '@/lib/services/inventory';

/**
 * Adjust one product's stock at one warehouse (design 129). Applies at once and is
 * recorded as an immutable movement; stock can't go below zero.
 * @param {{ open: boolean, onClose: () => void, product?: any, onDone: () => void }} props
 */
export function AdjustStockDialog({ open, onClose, product, onDone }) {
  const warehouses = useResource(() => inventoryService.warehouses(), []);
  const products = useResource(() => (product ? Promise.resolve(null) : inventoryService.listStock({})), [product?.productId]);
  const [productId, setProductId] = useState(product?.productId ?? '');
  const [warehouseId, setWarehouseId] = useState('');
  const [reason, setReason] = useState('GOODS_RECEIVED');
  const [quantity, setQuantity] = useState('');
  const sign = REASON_SIGN[reason];
  const wh = warehouseId || warehouses.data?.[0]?.id || '';
  const chosen = product ?? products.data?.find((p) => p.productId === productId);
  const current = chosen?.warehouses.find((w) => w.warehouseId === wh)?.onHand;

  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      size="drawer"
      title={product ? `Adjust stock · ${product.sku}` : 'Create stock adjustment'}
      description="Applies immediately and is recorded in the movement history, which can't be edited. Stock never goes below zero."
      confirmLabel="Apply adjustment"
      noteLabel={['CORRECTION', 'OTHER'].includes(reason) ? 'Note (required)' : 'Note or reference (e.g. PO number)'}
      noteRequired={['CORRECTION', 'OTHER'].includes(reason)}
      onConfirm={async ({ note }) => {
        const n = Number(quantity);
        if (!chosen) throw new Error('Choose a product.');
        if (!Number.isInteger(n) || (sign !== null && n === 0) || (sign === null && n < 0)) throw new Error(sign === null ? 'Enter the counted quantity.' : 'Enter a whole number other than 0.');
        const item = sign === null ? { productId: chosen.productId, countedQuantity: n } : { productId: chosen.productId, change: sign === 0 ? n : sign * Math.abs(n) };
        await inventoryService.adjust({ warehouseId: wh, reason, note, items: [item] });
        onDone();
      }}
      successMessage="Stock adjusted"
    >
      {!product && (
        <SelectField
          label="Product"
          value={productId}
          onChange={(e) => setProductId(e.target.value)}
          options={[{ value: '', label: products.data ? 'Choose a product…' : 'Loading…', disabled: true }, ...(products.data ?? []).map((p) => ({ value: p.productId, label: `${p.name} · ${p.sku}` }))]}
        />
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <SelectField label="Warehouse" value={wh} onChange={(e) => setWarehouseId(e.target.value)} options={(warehouses.data ?? []).map((w) => ({ value: w.id, label: `${w.code} · ${w.name}` }))} />
        <SelectField label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} options={ADJUSTMENT_REASONS.map((r) => ({ value: r, label: humanize(r) }))} />
      </div>
      <TextField
        label={sign === null ? 'Counted quantity' : sign === 0 ? 'Change (+ or −)' : sign > 0 ? 'Quantity to add' : 'Quantity to remove'}
        type="number"
        inputMode="numeric"
        value={quantity}
        onChange={(e) => setQuantity(e.target.value)}
        hint={current !== undefined ? `On hand at this warehouse: ${current}` : undefined}
      />
    </ActionDialog>
  );
}
