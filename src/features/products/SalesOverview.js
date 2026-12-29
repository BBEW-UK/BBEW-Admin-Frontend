'use client';

import { useState } from 'react';

import { money } from '@/components/screens/cells';
import { ProductCell } from '@/components/screens/ProductCell';
import { MeterList } from '@/components/ui/Charts';
import { DataTable } from '@/components/ui/DataTable';
import { Dialog } from '@/components/ui/Dialog';
import { SelectField } from '@/components/ui/Field';
import { ErrorState, Skeleton } from '@/components/ui/States';
import { cn } from '@/lib/cn';
import { formatInteger, formatIntegerShort, formatMoney, formatMoneyShort } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { analyticsService, SALES_PERIODS } from '@/lib/services/analytics';

const units = (n, one = 'unit') => `${formatInteger(n)} ${n === 1 ? one : `${one}s`}`;

const COLUMNS = [
  { key: 'product', header: 'Product', primary: true, cell: (p) => <ProductCell name={p.name} sku={p.sku} src={p.imageUrl} truncate className="max-w-64" /> },
  { key: 'units', header: 'Sold', align: 'right', cell: (p) => formatIntegerShort(p.units) },
  { key: 'revenue', header: 'Revenue', align: 'right', mobile: 'end', cell: (p) => money(p.revenueExVat) },
  { key: 'trade', header: 'Trade', align: 'right', cell: (p) => money(p.tradeRevenueExVat) },
  { key: 'retail', header: 'Retail', align: 'right', cell: (p) => money(p.retailRevenueExVat) },
  { key: 'stock', header: 'Stock', align: 'right', cell: (p) => formatIntegerShort(p.stock.available) },
  { key: 'discounts', header: 'Discounts', align: 'right', cell: (p) => money(p.discountsExVat) },
  { key: 'returns', header: 'Returned', align: 'right', cell: (p) => formatIntegerShort(p.returnedUnits) },
];

/**
 * Sales, Trade against retail revenue, stock, discounts and returns of the chosen products
 * over a period; with several products, each one's figures too.
 * @param {{ ids: string[], days: string }} props
 */
export function SalesOverview({ ids, days }) {
  const data = useResource(() => analyticsService.products({ ids, days: Number(days) }), [ids.join(), days]);
  if (data.error) return <ErrorState error={data.error} onRetry={data.reload} />;
  const t = data.data?.total;
  if (!t) return <Skeleton className="h-56" />;

  const figures = [
    { label: 'Revenue ex VAT', value: formatMoneyShort(t.revenueExVat), exact: formatMoney(t.revenueExVat), note: 'In this period' },
    { label: 'Sales', value: formatIntegerShort(t.units), exact: units(t.units), note: `in ${units(t.orders, 'order')}` },
    { label: 'In stock', value: formatIntegerShort(t.stockAvailable), exact: units(t.stockAvailable), note: t.stockProblems ? `${t.stockProblems} low or out of stock` : 'No stock alerts', tone: t.stockProblems ? 'text-warning' : undefined },
    { label: 'Discounts given', value: formatMoneyShort(t.discountsExVat), exact: formatMoney(t.discountsExVat), note: 'Off these orders' },
    { label: 'Returned', value: formatIntegerShort(t.returnedUnits), exact: units(t.returnedUnits), note: `${units(t.returnOrders, 'return')} · ${formatMoneyShort(t.returnValueExVat)}` },
  ];
  const part = (label, value) => ({ label, value: Number(value), display: formatMoneyShort(value) });

  return (
    <div className="flex flex-col gap-5">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {figures.map((f) => (
          <div key={f.label} className="min-w-0 rounded-md bg-surface-2 p-3">
            <dt className="text-meta text-muted">{f.label}</dt>
            <dd title={f.exact} className="mt-1 font-display text-figure text-fg tabular-nums">
              {f.value}
            </dd>
            <dd className={cn('mt-0.5 text-meta text-muted', f.tone)}>{f.note}</dd>
          </div>
        ))}
      </dl>
      <div>
        <h3 className="mb-3 text-h5 text-fg">Trade and retail revenue</h3>
        <MeterList label="Revenue by account type" max={Number(t.revenueExVat)} items={[part('Trade accounts', t.tradeRevenueExVat), part('Retail customers and guests', t.retailRevenueExVat)]} />
      </div>
      {ids.length > 1 && (
        <div className="min-w-0">
          <h3 className="mb-3 text-h5 text-fg">Each product</h3>
          <DataTable columns={COLUMNS} rows={data.data.products} rowHref={(p) => `/products/view?id=${p.id}`} caption="Figures per product" minWidth="52rem" />
        </div>
      )}
    </div>
  );
}

export function PeriodSelect({ value, onChange }) {
  return <SelectField label="Period" hideLabel size="sm" value={value} onChange={(e) => onChange(e.target.value)} options={SALES_PERIODS} />;
}

/** The selected products' figures, in a side drawer over the list. */
export function SalesOverviewDialog({ open, ids, onClose }) {
  const [days, setDays] = useState('30');
  return (
    <Dialog open={open} onClose={onClose} size="drawer-lg" title="Product overview" description={`${units(ids.length, 'product')} selected.`}>
      <div className="flex flex-col gap-4 pb-4">
        <div className="self-start">
          <PeriodSelect value={days} onChange={setDays} />
        </div>
        {open && <SalesOverview ids={ids} days={days} />}
      </div>
    </Dialog>
  );
}
