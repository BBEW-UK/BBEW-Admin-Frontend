'use client';

import { ProductCell } from '@/components/screens/ProductCell';
import { Trash2 } from 'lucide-react';

import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { formatInteger, formatMoney } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { APPROVAL_DISCOUNT_LIMIT, quotationsService } from '@/lib/services/quotations';

const input =
  'h-11 rounded-md border border-border-strong bg-field px-2 text-right text-body tabular-nums outline-none focus:border-focus focus:ring-3 focus:ring-focus/25';

/**
 * Editable quote lines: quantity, quoted unit price ex VAT and (mock only) a discount %.
 * The requested quantity and the account's own price stay visible beside the proposal.
 * Line totals come from `priced` (the service), never from arithmetic here; live mode has
 * none until the version is sent.
 *
 * @param {{ value: Array<{ productId: string, quantity: number, requestedQuantity?: number, unitPriceExVat: string, discountPercent?: number }>,
 *   onChange: (next: any[]) => void, priced?: Array<{ productId: string, regularUnitExVat?: string | null, lineTotalExVat: string | null }>,
 *   customerType: string }} props
 */
export function QuotationLines({ value, onChange, priced = [], customerType }) {
  const products = useResource(() => quotationsService.products(''), []);
  const discounts = quotationsService.features?.percentDiscounts ?? false;
  const byId = Object.fromEntries((products.data ?? []).map((p) => [p.id, p]));
  const pricedById = Object.fromEntries(priced.map((l) => [l.productId, l]));
  const set = (productId, patch) => onChange(value.map((l) => (l.productId === productId ? { ...l, ...patch } : l)));
  const add = (productId) => {
    const p = byId[productId];
    if (!p || value.some((l) => l.productId === productId)) return;
    const price = customerType === 'TRADE' ? p.tradePriceExVat : p.priceExVat;
    onChange([...value, { productId, sku: p.sku, name: p.name, imageUrl: p.imageUrl, quantity: 1, unitPriceExVat: price ?? '', discountPercent: 0 }]);
  };
  const ownPrice = (l) => pricedById[l.productId]?.regularUnitExVat ?? (byId[l.productId] ? (customerType === 'TRADE' ? byId[l.productId].tradePriceExVat : byId[l.productId].priceExVat) : null);

  return (
    <div className="flex flex-col gap-3">
      <Select
        aria-label="Add product"
        title="Add product"
        value=""
        onChange={(e) => add(e.target.value)}
        className="sm:max-w-md"
        options={[
          { value: '', label: products.data ? 'Add product from catalogue…' : products.error ? 'Products could not be loaded' : 'Loading…', disabled: true },
          ...(products.data ?? []).map((p) => ({ value: p.id, label: `${p.name} · ${p.sku}`, disabled: value.some((l) => l.productId === p.id) })),
        ]}
      />
      {value.length === 0 ? (
        <p className="rounded-md border border-dashed border-border-strong p-4 text-center text-caption text-muted">No lines yet.</p>
      ) : (
        <div className="relative overflow-x-auto rounded-md border border-border">
          <table className={`w-full text-body ${discounts ? 'min-w-[46rem]' : 'min-w-[38rem]'}`}>
            <caption className="sr-only">Quote lines</caption>
            <thead className="bg-surface-2 text-left text-meta text-muted">
              <tr>
                <th scope="col" className="px-3 py-2 font-semibold">Product (requested vs proposed)</th>
                <th scope="col" className="px-3 py-2 text-right font-semibold">Qty</th>
                <th scope="col" className="px-3 py-2 text-right font-semibold">Unit ex VAT (£)</th>
                {discounts && <th scope="col" className="px-3 py-2 text-right font-semibold">Disc %</th>}
                <th scope="col" className="px-3 py-2 text-right font-semibold">Line ex VAT</th>
                <th scope="col" className="w-12 px-1 py-2">
                  <span className="sr-only">Remove</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {value.map((l) => {
                const p = byId[l.productId];
                const name = p?.name ?? l.name ?? '…';
                const over = discounts && Number(l.discountPercent) > APPROVAL_DISCOUNT_LIMIT;
                const own = ownPrice(l);
                const total = pricedById[l.productId]?.lineTotalExVat;
                return (
                  <tr key={l.productId}>
                    <td className="px-3 py-2">
                      <ProductCell
                        name={name}
                        sku={p?.sku ?? l.sku}
                        src={p?.imageUrl ?? l.imageUrl}
                        detail={[l.requestedQuantity !== undefined && `Requested ${formatInteger(l.requestedQuantity)}`, own && `Account price ${formatMoney(own)}`].filter(Boolean).join(' · ')}
                      />
                    </td>
                    <td className="px-3 py-2 text-right">
                      <input type="number" min={1} inputMode="numeric" aria-label={`Quantity of ${name}`} value={l.quantity} onChange={(e) => set(l.productId, { quantity: Math.max(1, Number(e.target.value) || 1) })} className={`${input} w-20`} />
                    </td>
                    <td className="px-3 py-2 text-right">
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label={`Unit price of ${name}`}
                        placeholder={own ?? '0.00'}
                        value={l.unitPriceExVat ?? ''}
                        onChange={(e) => set(l.productId, { unitPriceExVat: e.target.value.replace(/[^\d.]/g, '') })}
                        className={`${input} w-24`}
                      />
                    </td>
                    {discounts && (
                      <td className="px-3 py-2 text-right">
                        <input
                          type="number"
                          min={0}
                          max={50}
                          step={0.5}
                          inputMode="decimal"
                          aria-label={`Discount for ${name}`}
                          aria-describedby={over ? `over-${l.productId}` : undefined}
                          value={l.discountPercent ?? 0}
                          onChange={(e) => set(l.productId, { discountPercent: Math.min(50, Math.max(0, Number(e.target.value) || 0)) })}
                          className={`${input} w-20 ${over ? 'border-warning' : ''}`}
                        />
                        {over && (
                          <span id={`over-${l.productId}`} className="block text-meta text-warning">
                            Needs approval
                          </span>
                        )}
                      </td>
                    )}
                    <td className="px-3 py-2 text-right tabular-nums">{total ? formatMoney(total) : '—'}</td>
                    <td className="px-1 py-2">
                      <Button variant="ghost" size="icon" icon={Trash2} aria-label={`Remove ${name}`} onClick={() => onChange(value.filter((x) => x.productId !== l.productId))} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
