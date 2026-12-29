'use client';

import { ArrowRight, Eye, ImageOff, Pencil, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { useLayoutEffect, useState } from 'react';

import { RecordHeader, RecordLoader } from '@/components/screens/RecordScreen';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Panel } from '@/components/ui/Panel';
import { ErrorState, Skeleton } from '@/components/ui/States';
import { TagChip } from '@/components/ui/TagChip';
import { Thumb } from '@/components/ui/Thumb';
import { useAuth } from '@/lib/auth/AuthProvider';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { VAT_PERCENTS, VISIBILITY_LABELS } from '@/lib/catalogue';
import { cn } from '@/lib/cn';
import { formatDate, formatInteger, formatMoney, humanize } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { ANALYTICS_AVAILABLE } from '@/lib/services/analytics';
import { productsService } from '@/lib/services/catalogue';

import { PeriodSelect, SalesOverview } from './SalesOverview';

/**
 * Product details (client admin review, ADR 0016): photo and key facts, pricing and stock at
 * a glance. Read only; "Edit product" opens the full form. Prices and stock come from their
 * own APIs, so each card loads by itself and needs its own permission.
 */
export function ProductDetail() {
  return (
    <RecordLoader get={productsService.get} backHref="/products" backLabel="Back to products" noun="Product">
      {(product) => <ProductScreen key={product.id} product={product} />}
    </RecordLoader>
  );
}

function ProductScreen({ product }) {
  const { can } = useAuth();
  const canPrices = can(PERMISSIONS.PRICING_VIEW);
  const canStock = can(PERMISSIONS.INVENTORY_VIEW);
  const pricing = useResource(() => (canPrices ? productsService.pricing(product.id) : Promise.resolve(null)), [product.id, canPrices]);

  const facts = [
    { label: 'Brand', value: product.brand?.name ?? 'No brand' },
    { label: 'Category', value: product.primaryCategory?.name ?? 'No category' },
    { label: 'Selling unit', value: pricing.data?.packSize ? `${humanize(product.sellingUnit)} of ${pricing.data.packSize}` : humanize(product.sellingUnit) },
    canPrices && { label: 'Trade pricing', value: pricing.data ? (pricing.data.trade ? 'Enabled' : 'Not set') : pricing.error ? '—' : <Skeleton className="h-5 w-16" /> },
    { label: 'Last updated', value: formatDate(product.updatedAt) },
  ].filter(Boolean);

  return (
    <>
      <RecordHeader
        backHref="/products"
        backLabel="Back to products"
        title={product.name}
        meta={
          <p className="text-caption break-words text-muted">
            <span className="font-mono">{product.sku}</span> · {product.primaryCategory?.name ?? 'No category'}
          </p>
        }
        actions={
          <div className="flex w-full flex-wrap gap-2 *:flex-1 sm:w-auto sm:*:flex-none">
            <Button variant="secondary" icon={Eye} href={`/products/preview?id=${product.id}`}>
              Preview
            </Button>
            <Button icon={can(PERMISSIONS.CATALOGUE_EDIT) ? Pencil : undefined} href={`/products/edit?id=${product.id}`}>
              {can(PERMISSIONS.CATALOGUE_EDIT) ? 'Edit product' : 'View full record'}
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:gap-5 xl:grid-cols-3">
        <Panel className={canPrices ? 'xl:col-span-2' : 'xl:col-span-3'} bodyClassName="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-6">
          <Gallery product={product} />
          <div className="min-w-0">
            <div className="flex flex-wrap gap-1.5">
              <StatusBadge status={product.status} />
              {product.visibility !== 'PUBLIC' && <StatusBadge status={product.visibility} label={VISIBILITY_LABELS[product.visibility]} />}
              {product.sponsored && <Badge tone="info">Sponsored</Badge>}
              {product.discountPercent && <Badge tone="primary">{product.discountPercent}% off</Badge>}
              {product.tags.map((t) => (
                <TagChip key={t.id} name={t.name} colour={t.colour} />
              ))}
            </div>
            <h2 className="mt-4 text-section text-fg">Product details</h2>
            <FactRows rows={facts} className="mt-1" />
          </div>
        </Panel>
        {canPrices && <PricingPanel product={product} pricing={pricing} />}
      </div>

      {ANALYTICS_AVAILABLE && <SalesPanel product={product} />}
      {canStock && <StockPanel product={product} />}
    </>
  );
}

function SalesPanel({ product }) {
  const [days, setDays] = useState('30');
  return (
    <Panel title="Sales overview" description="Revenue, stock, discounts and returns" className="mt-4 lg:mt-5" actions={<PeriodSelect value={days} onChange={setDays} />}>
      <SalesOverview ids={[product.id]} days={days} />
    </Panel>
  );
}

/** Label and value lines with dividers. */
function FactRows({ rows, className, money = false }) {
  return (
    <dl className={cn('divide-y divide-border text-body', className)}>
      {rows.map((row) => (
        <div key={row.label} className="flex items-baseline justify-between gap-4 py-3">
          <dt className="shrink-0 text-muted">{row.label}</dt>
          <dd className={cn('min-w-0 text-right break-words text-fg tabular-nums', money ? 'font-display text-amount' : 'font-semibold')}>{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The main photo, with thumbnails to switch when there are several. */
function Gallery({ product }) {
  const { images } = product;
  const [chosen, setChosen] = useState(0);
  // The choice is transient: back to the main photo when the route is hidden (Activity).
  useLayoutEffect(() => () => setChosen(0), []);
  const image = images[chosen] ?? images[0];

  return (
    <div className="min-w-0">
      <div className="grid aspect-square max-h-96 w-full place-items-center overflow-hidden rounded-lg border border-border bg-surface-2 max-sm:max-h-64">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element -- media host or blob: URLs, see Thumb
          <img src={image.url} alt={image.altText || product.name} className="size-full min-h-0 object-contain p-3" />
        ) : (
          <span className="flex flex-col items-center gap-2 text-caption text-muted">
            <ImageOff aria-hidden className="size-9" strokeWidth={1.5} />
            No photo yet
          </span>
        )}
      </div>
      {images.length > 1 && (
        <ul aria-label="Photos" className="scrollbar-none relative mt-2 flex gap-2 overflow-x-auto p-1">
          {images.map((img, i) => (
            <li key={img.id} className="shrink-0">
              <button
                type="button"
                aria-label={`Photo ${i + 1} of ${images.length}`}
                aria-pressed={img === image}
                onClick={() => setChosen(i)}
                className={cn('block rounded-md', img === image && 'outline-2 outline-offset-1 outline-primary')}
              >
                <Thumb src={img.url} fit="contain" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Live price lists hold prices ex VAT only, so the headline says which kind it shows. */
function PricingPanel({ product, pricing }) {
  const p = pricing.data;
  const gross = Boolean(p?.retail?.gross ?? p?.trade?.gross);
  // While the product is discounted the tiles show the price customers pay now.
  const now = (price) => price?.sale ?? price;
  const show = (price) => (price ? formatMoney(gross ? now(price).gross : now(price).net) : 'Not set');
  return (
    <Panel title="Pricing" description={p ? (gross ? 'Prices include VAT' : 'Prices exclude VAT') : undefined}>
      {pricing.error ? (
        <ErrorState error={pricing.error} onRetry={pricing.reload} />
      ) : !p ? (
        <Skeleton className="h-48" />
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3">
            <PriceTile label="Retail price" value={show(p.retail)} className="bg-primary-soft text-fg" />
            <PriceTile label="Trade price" value={show(p.trade)} className="bg-info-soft text-info" />
          </dl>
          <FactRows
            money
            className="mt-3"
            rows={[
              p.retail?.sale && { label: 'Usual retail price', value: formatMoney(p.retail.gross) },
              p.trade?.sale && { label: 'Usual Trade price', value: formatMoney(p.trade.gross) },
              gross && p.retail && { label: 'Retail ex. VAT', value: formatMoney(now(p.retail).net) },
              gross && p.trade && { label: 'Trade ex. VAT', value: formatMoney(now(p.trade).net) },
              { label: 'VAT rate', value: VAT_PERCENTS[product.vatRate] ?? '—' },
              p.retailPerItem && { label: 'Retail per item', value: formatMoney(p.retailPerItem) },
            ].filter(Boolean)}
          />
        </>
      )}
    </Panel>
  );
}

function PriceTile({ label, value, className }) {
  return (
    <div className={cn('@container min-w-0 rounded-md p-3 sm:p-4', className)}>
      <dt className="text-meta font-semibold">{label}</dt>
      <dd className="mt-1 font-display text-kpi tabular-nums">{value}</dd>
    </div>
  );
}

const STOCK_ALERTS = {
  LOW_STOCK: { title: 'Low stock', className: 'bg-warning-soft', tone: 'text-warning', text: (s) => `Stock is at or below the reorder level of ${formatInteger(s.lowStockLevel)}.` },
  OUT_OF_STOCK: { title: 'Out of stock', className: 'bg-danger-soft', tone: 'text-danger', text: () => 'None left to sell. Order more or adjust the stock.' },
};

function StockPanel({ product }) {
  const stock = useResource(() => productsService.stock(product.id), [product.id]);
  const s = stock.data;
  const alert = s && STOCK_ALERTS[s.status];
  const figures = s && [
    { label: 'Available stock', value: s.available },
    // The API reserves nothing (placing an order takes the stock), but it knows what is on its way.
    s.reserved === null ? { label: 'Incoming', value: s.incoming } : { label: 'Reserved', value: s.reserved },
    { label: 'On hand', value: s.onHand },
    { label: 'Reorder level', value: s.lowStockLevel },
  ];
  return (
    <Panel
      title="Inventory"
      className="mt-4 lg:mt-5"
      actions={<ArrowLink href={`/inventory?q=${encodeURIComponent(product.sku)}`}>View inventory</ArrowLink>}
    >
      {stock.error ? (
        <ErrorState error={stock.error} onRetry={stock.reload} />
      ) : !s ? (
        <Skeleton className="h-24" />
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-5 lg:grid-cols-4">
            {figures.map((f, i) => (
              <div key={f.label} className={cn('min-w-0', i % 2 === 1 && 'border-l border-border pl-4', i === 2 && 'lg:border-l lg:border-border lg:pl-4')}>
                <dt className="text-body text-muted">{f.label}</dt>
                <dd className="mt-1 font-display text-figure text-fg tabular-nums">{f.value === null || f.value === undefined ? 'Not set' : formatInteger(f.value)}</dd>
              </div>
            ))}
          </dl>
          {alert && (
            <div role="status" className={cn('mt-5 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md px-4 py-2', alert.className)}>
              <p className={cn('flex items-center gap-2 text-body font-semibold', alert.tone)}>
                <TriangleAlert aria-hidden className="size-[18px]" />
                {alert.title}
              </p>
              <p className="min-w-0 text-body text-fg max-sm:w-full sm:flex-1">{alert.text(s)}</p>
              <ArrowLink href="/inventory/alerts">Review stock</ArrowLink>
            </div>
          )}
        </>
      )}
    </Panel>
  );
}

function ArrowLink({ href, children }) {
  return (
    <Link href={href} className="group -my-2 inline-flex min-h-11 items-center gap-1.5 text-caption font-semibold text-link hover:underline">
      {children}
      <ArrowRight aria-hidden className="size-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none" />
    </Link>
  );
}
