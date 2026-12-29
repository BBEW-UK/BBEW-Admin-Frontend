'use client';

import { FolderTree } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { SelectField } from '@/components/ui/Field';
import { Panel } from '@/components/ui/Panel';
import { ErrorState, Skeleton } from '@/components/ui/States';
import { cn } from '@/lib/cn';
import { formatIntegerShort, formatMoney, formatMoneyShort } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { analyticsService, ANALYTICS_AVAILABLE, SALES_PERIODS } from '@/lib/services/analytics';

import { ProductCell } from './ProductCell';

/**
 * The five best-selling products and categories, by revenue ex VAT (Products, Dashboard;
 * Categories shows the categories alone). Hidden while the API has no figures for it.
 * @param {{ show?: 'both' | 'categories', className?: string }} props
 */
export function TrendingPanels({ show = 'both', className }) {
  const [days, setDays] = useState('30');
  const trending = useResource(() => (ANALYTICS_AVAILABLE ? analyticsService.trending({ days: Number(days) }) : Promise.resolve(null)), [days]);
  if (!ANALYTICS_AVAILABLE) return null;

  const period = (
    <SelectField label="Period" hideLabel size="sm" value={days} onChange={(e) => setDays(e.target.value)} options={SALES_PERIODS} />
  );

  return (
    <div className={cn('grid grid-cols-1 gap-4 lg:gap-5', show === 'both' && 'xl:grid-cols-2', className)}>
      {show === 'both' && (
        <Panel title="Trending products" description="Top 5 by revenue ex VAT" actions={period} bodyClassName="py-1 sm:py-1.5">
          <Ranking
            state={trending}
            rows={trending.data?.products}
            href={(p) => `/products/view?id=${p.id}`}
            render={(p) => <ProductCell name={p.name} sku={p.sku} src={p.imageUrl} truncate className="font-semibold" />}
          />
        </Panel>
      )}
      <Panel title="Trending categories" description="Top 5 by revenue ex VAT" actions={show === 'both' ? null : period} bodyClassName="py-1 sm:py-1.5">
        <Ranking
          state={trending}
          rows={trending.data?.categories}
          href={(c) => `/products?category=${c.id}`}
          render={(c) => (
            <span className="flex min-w-0 items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-md bg-info-soft text-info">
                <FolderTree aria-hidden className="size-5" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-body font-semibold text-fg">{c.name}</span>
                <span className="block text-meta text-muted">
                  {c.productCount} {c.productCount === 1 ? 'product' : 'products'}
                </span>
              </span>
            </span>
          )}
        />
      </Panel>
    </div>
  );
}

function Ranking({ state, rows, href, render }) {
  if (state.error) return <ErrorState error={state.error} onRetry={state.reload} className="my-3" />;
  if (!rows) {
    return (
      <div className="flex flex-col gap-3 py-3">
        {[0, 1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-11" />
        ))}
      </div>
    );
  }
  if (rows.length === 0) return <p className="py-6 text-center text-body text-muted">Nothing sold in this period.</p>;
  return (
    <ol className="divide-y divide-border">
      {rows.map((row, i) => (
        <li key={row.id}>
          <Link href={href(row)} className="-mx-2 flex min-h-14 items-center gap-3 rounded-md px-2 py-2 transition-colors hover:bg-surface-2">
            <span className="w-4 shrink-0 text-center font-display text-amount text-muted tabular-nums">{i + 1}</span>
            <span className="min-w-0 flex-1">{render(row)}</span>
            <span className="shrink-0 text-right">
              <span title={formatMoney(row.revenueExVat)} className="block font-display text-amount text-fg tabular-nums">
                {formatMoneyShort(row.revenueExVat)}
              </span>
              <span className="flex items-center justify-end gap-2 text-meta text-muted">
                <span>{formatIntegerShort(row.units)} sold</span>
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
