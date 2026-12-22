'use client';

import { Minus, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { formatMoney } from '@/lib/format';
import { useDebouncedValue } from '@/lib/hooks/useDebouncedValue';
import { useResource } from '@/lib/hooks/useResource';

/**
 * Choose products and quantities (create order, prepare quotation, draft invoice).
 * `value` is [{ productId, quantity }]. Unit prices are the list or trade price for the
 * customer type; line totals come from the service's quote (`lineTotals`), never from
 * arithmetic here (money stays decimal strings).
 *
 * @param {{ value: Array<{ productId: string, quantity: number }>, onChange: (next: any[]) => void,
 *   searchProducts: (q: string) => Promise<any[]>, priceKey?: 'priceExVat' | 'tradePriceExVat',
 *   lineTotals?: Record<string, string> }} props
 */
export function ProductLinesEditor({ value, onChange, searchProducts, priceKey = 'priceExVat', lineTotals = {} }) {
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search, 200);
  const results = useResource(() => searchProducts(q), [q]);
  const all = useResource(() => searchProducts(''), []);
  const byId = Object.fromEntries((all.data ?? []).map((p) => [p.id, p]));
  const chosen = new Set(value.map((l) => l.productId));

  const setQty = (productId, quantity) => onChange(value.map((l) => (l.productId === productId ? { ...l, quantity: Math.max(1, quantity) } : l)));
  const remove = (productId) => onChange(value.filter((l) => l.productId !== productId));
  const add = (productId) => productId && !chosen.has(productId) && onChange([...value, { productId, quantity: 1 }]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search product name, SKU or brand…"
          aria-label="Search products"
          className="h-11 min-w-0 flex-1 rounded-md border border-border-strong bg-surface px-3 text-body outline-none focus:border-focus focus:ring-3 focus:ring-focus/25"
        />
        <Select
          aria-label="Add product"
          title="Add product"
          value=""
          onChange={(e) => add(e.target.value)}
          className="sm:w-80"
          options={[
            { value: '', label: results.data ? `Add product (${results.data.length} found)…` : 'Loading…', disabled: true },
            ...(results.data ?? []).map((p) => ({ value: p.id, label: `${p.name} · ${formatMoney(p[priceKey])}`, disabled: chosen.has(p.id) })),
          ]}
        />
      </div>

      {value.length === 0 ? (
        <p className="rounded-md border border-dashed border-border-strong p-4 text-center text-caption text-muted">No products yet. Search and add the first one.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border rounded-md border border-border">
          {value.map((line) => {
            const p = byId[line.productId];
            return (
              <li key={line.productId} className="flex flex-wrap items-center gap-3 p-3">
                <div className="min-w-0 flex-1 basis-48">
                  <p className="truncate text-body text-fg">{p?.name ?? '…'}</p>
                  <p className="text-meta text-muted">
                    <span className="font-mono">{p?.sku}</span> · Stock {p?.stock ?? '—'} · {p ? formatMoney(p[priceKey]) : '—'} each
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <Button variant="secondary" size="icon" aria-label="Decrease quantity" icon={Minus} onClick={() => setQty(line.productId, line.quantity - 1)} />
                  <input
                    type="number"
                    min={1}
                    inputMode="numeric"
                    aria-label={`Quantity of ${p?.name ?? 'product'}`}
                    value={line.quantity}
                    onChange={(e) => setQty(line.productId, Number(e.target.value) || 1)}
                    className="h-11 w-16 rounded-md border border-border-strong bg-surface text-center text-body tabular-nums outline-none focus:border-focus focus:ring-3 focus:ring-focus/25"
                  />
                  <Button variant="secondary" size="icon" aria-label="Increase quantity" icon={Plus} onClick={() => setQty(line.productId, line.quantity + 1)} />
                </div>
                <span className="w-24 text-right text-body tabular-nums">{lineTotals[line.productId] ? formatMoney(lineTotals[line.productId]) : '—'}</span>
                <Button variant="ghost" size="icon" aria-label={`Remove ${p?.name ?? 'product'}`} icon={Trash2} onClick={() => remove(line.productId)} />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
