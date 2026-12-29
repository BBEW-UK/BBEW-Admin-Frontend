'use client';

import { ChevronRight, FileText, ImageOff, Minus, Package, Pencil, Plus, ShoppingBasket } from 'lucide-react';
import Link from 'next/link';
import { useLayoutEffect, useState } from 'react';

import { RecordHeader, RecordLoader } from '@/components/screens/RecordScreen';
import { Button } from '@/components/ui/Button';
import { TagChip } from '@/components/ui/TagChip';
import { Tabs } from '@/components/ui/Tabs';
import { Thumb } from '@/components/ui/Thumb';
import { useAuth } from '@/lib/auth/AuthProvider';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { VAT_PERCENTS } from '@/lib/catalogue';
import { cn } from '@/lib/cn';
import { formatInteger, formatMoney, humanize } from '@/lib/format';
import { productsService } from '@/lib/services/catalogue';

const SHOPPERS = [
  { value: 'retail', label: 'Retail customer' },
  { value: 'trade', label: 'Trade account' },
];
const SCREENS = [
  { value: 'desktop', label: 'Desktop' },
  { value: 'phone', label: 'Phone' },
];

const STOCK_TEXT = {
  IN_STOCK: { label: 'In stock', className: 'text-success' },
  LOW_STOCK: { label: 'Low stock', className: 'text-warning' },
  OUT_OF_STOCK: { label: 'Out of stock', className: 'text-danger' },
};

/** The product page as the storefront shows it, for a retail or a Trade shopper. */
export function ProductPreview() {
  return (
    <RecordLoader get={productsService.preview} backHref="/products" backLabel="Back to products" noun="Product">
      {(data) => <PreviewScreen key={data.product.id} data={data} />}
    </RecordLoader>
  );
}

/** Why customers can't see the page yet, or null. */
function hiddenReason(product, shopper) {
  if (product.status !== 'PUBLISHED') return `This product is ${product.status === 'DRAFT' ? 'a draft' : 'archived'}, so customers can’t see this page.`;
  if (product.visibility === 'TRADE_HIDDEN' && shopper === 'retail') return 'Only Trade accounts see this product. Retail customers can’t open this page.';
  if (product.visibility === 'RESTRICTED') return 'Only the accounts in this product’s range can open this page.';
  return null;
}

function PreviewScreen({ data }) {
  const { product } = data;
  const { can } = useAuth();
  const [shopper, setShopper] = useState('retail');
  const [screen, setScreen] = useState('desktop');
  const hidden = hiddenReason(product, shopper);

  return (
    <>
      <RecordHeader
        backHref={`/products/view?id=${product.id}`}
        backLabel="Back to product details"
        eyebrow="Customer page preview"
        title={product.name}
        actions={
          can(PERMISSIONS.CATALOGUE_EDIT) && (
            <Button variant="secondary" icon={Pencil} href={`/products/edit?id=${product.id}`}>
              Edit product
            </Button>
          )
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Tabs tabs={SHOPPERS} value={shopper} onChange={setShopper} ariaLabel="Preview as" />
        <Tabs tabs={SCREENS} value={screen} onChange={setScreen} ariaLabel="Screen size" className="max-sm:hidden" />
      </div>
      {hidden && (
        <p role="status" className="mb-4 rounded-md border border-warning/40 bg-warning-soft px-3 py-2.5 text-body text-fg">
          {hidden}
        </p>
      )}
      <div className={cn('@container mx-auto w-full overflow-hidden rounded-lg border border-border bg-bg shadow-card transition-[max-width] duration-300 motion-reduce:transition-none', screen === 'phone' ? 'max-w-97' : 'max-w-full')}>
        <CustomerPage data={data} trade={shopper === 'trade'} />
      </div>
    </>
  );
}

/** The price a shopper pays: Trade sees the Trade price ex VAT first, retail the price with VAT. */
function PriceBlock({ pricing, vatRate, trade, small = false }) {
  const price = trade ? (pricing?.trade ?? pricing?.retail) : pricing?.retail;
  if (!price) return <p className="text-body text-muted">Price on request</p>;
  const now = price.sale ?? price;
  const figure = (p) => formatMoney((trade ? p.net : (p.gross ?? p.net)) ?? p.net);
  const vatFree = vatRate === 'EXEMPT' || vatRate === 'ZERO';
  const label = vatFree ? 'No VAT' : trade || !now.gross ? 'ex VAT' : 'inc VAT';
  return (
    <div>
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className={cn('font-display text-fg tabular-nums', small ? 'text-amount' : 'text-figure')}>{figure(now)}</span>
        {price.sale && <s className="text-body text-muted tabular-nums">{figure(price)}</s>}
        <span className="text-meta text-muted">{label}</span>
      </p>
      {!small && !vatFree && now.gross && <p className="text-caption text-muted">{trade ? `${formatMoney(now.gross)} inc VAT` : `${formatMoney(now.net)} ex VAT`}</p>}
    </div>
  );
}

function CustomerPage({ data, trade }) {
  const { product, pricing, stock, family, related } = data;
  const [photo, setPhoto] = useState(0);
  const [quantity, setQuantity] = useState(product.minOrderQuantity);
  // Transient: back to the start when the route is hidden (Activity).
  useLayoutEffect(
    () => () => {
      setPhoto(0);
      setQuantity(product.minOrderQuantity);
    },
    [product.minOrderQuantity],
  );
  const image = product.images[photo] ?? product.images[0];
  const specs = product.specifications.filter((s) => s.value !== null);
  const tradeOnly = product.visibility !== 'PUBLIC' && !trade;
  const soldOut = stock?.status === 'OUT_OF_STOCK';
  const step = product.orderIncrement;

  return (
    <div className="p-4 @3xl:p-8">
      <p className="flex flex-wrap items-center gap-1 text-caption text-muted">
        Products
        <ChevronRight aria-hidden className="size-4" />
        {product.primaryCategory?.name ?? 'No category'}
        <ChevronRight aria-hidden className="size-4" />
        <span className="font-semibold text-fg">{product.name}</span>
      </p>

      <div className="mt-4 grid grid-cols-1 gap-6 @3xl:grid-cols-2 @3xl:gap-10">
        <div className="min-w-0">
          <div className="grid aspect-square w-full place-items-center overflow-hidden rounded-lg border border-border bg-surface">
            {image ? (
              // eslint-disable-next-line @next/next/no-img-element -- media host or blob: URLs, see Thumb
              <img src={image.url} alt={image.altText || product.name} className="size-full min-h-0 object-contain p-6" />
            ) : (
              <ImageOff aria-label="No photo" className="size-10 text-subtle" />
            )}
          </div>
          {product.images.length > 1 && (
            <ul aria-label="Photos" className="mt-2 flex flex-wrap gap-2">
              {product.images.map((img, i) => (
                <li key={img.id}>
                  <button type="button" aria-label={`Photo ${i + 1}`} aria-pressed={img === image} onClick={() => setPhoto(i)} className={cn('block rounded-md', img === image && 'outline-2 outline-offset-1 outline-primary')}>
                    <Thumb src={img.url} fit="contain" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="min-w-0">
          {(product.sponsored || product.tags.length > 0) && (
            <div className="mb-3 flex flex-wrap gap-1.5">
              {product.sponsored && <span className="inline-flex h-6 items-center rounded-full border border-border bg-surface px-2.5 text-meta font-semibold text-muted">Sponsored</span>}
              {product.tags.map((t) => (
                <TagChip key={t.id} name={t.name} colour={t.colour} />
              ))}
            </div>
          )}
          <p className="text-caption text-muted">
            {product.brand && <span className="font-semibold text-fg">{product.brand.name} · </span>}
            <span className="font-mono">{product.sku}</span>
          </p>
          <h2 className="mt-1 font-display text-title text-fg">{product.name}</h2>
          {product.shortDescription && <p className="mt-2 text-body text-muted">{product.shortDescription}</p>}

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <PriceBlock pricing={pricing} vatRate={product.vatRate} trade={trade} />
            {product.discountPercent && <span className="inline-flex h-7 items-center rounded-full bg-primary px-3 text-caption font-semibold text-primary-fg">{product.discountPercent}% off</span>}
          </div>
          {stock && (
            <p className={cn('mt-2 text-body font-semibold', STOCK_TEXT[stock.status].className)}>
              {STOCK_TEXT[stock.status].label}
              {stock.status === 'LOW_STOCK' && ` · ${formatInteger(stock.available)} left`}
            </p>
          )}

          {family.length > 1 && <Family family={family} current={product} trade={trade} />}

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <div className="flex items-center rounded-md border border-border-strong bg-surface">
              <button type="button" aria-label="Less" disabled={quantity <= product.minOrderQuantity} onClick={() => setQuantity((q) => q - step)} className="grid size-11 place-items-center text-fg disabled:opacity-40">
                <Minus aria-hidden className="size-4" />
              </button>
              <span aria-live="polite" className="min-w-10 text-center text-body font-semibold text-fg tabular-nums">{quantity}</span>
              <button type="button" aria-label="More" disabled={product.maxOrderQuantity !== null && quantity >= product.maxOrderQuantity} onClick={() => setQuantity((q) => q + step)} className="grid size-11 place-items-center text-fg disabled:opacity-40">
                <Plus aria-hidden className="size-4" />
              </button>
            </div>
            <Button icon={ShoppingBasket} disabled className="flex-1" title="Customers add to their basket here">
              {tradeOnly ? 'Trade accounts only' : soldOut ? 'Out of stock' : 'Add to basket'}
            </Button>
          </div>
          <p className="mt-2 text-meta text-muted">
            Sold per {humanize(product.sellingUnit).toLowerCase()} · VAT {VAT_PERCENTS[product.vatRate]}. The basket button is off in the preview.
          </p>
        </div>
      </div>

      {product.description && (
        <PageSection title="Overview">
          <p className="text-body whitespace-pre-line text-fg">{product.description}</p>
        </PageSection>
      )}
      {specs.length > 0 && (
        <PageSection title="Specifications">
          <dl className="divide-y divide-border rounded-lg border border-border bg-surface px-4 text-body">
            {specs.map((s) => (
              <div key={s.attributeId} className="flex justify-between gap-4 py-2.5">
                <dt className="text-muted">{s.name}</dt>
                <dd className="text-right font-semibold text-fg">
                  {s.dataType === 'BOOLEAN' ? (s.value ? 'Yes' : 'No') : s.value}
                  {s.unit && ` ${s.unit}`}
                </dd>
              </div>
            ))}
          </dl>
        </PageSection>
      )}
      {product.documents.length > 0 && (
        <PageSection title="Documents">
          <ul className="flex flex-col gap-2">
            {product.documents.map((d) => (
              <li key={d.id}>
                <a href={d.url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 text-body text-link hover:underline">
                  <FileText aria-hidden className="size-4" />
                  {d.title}
                </a>
              </li>
            ))}
          </ul>
        </PageSection>
      )}
      {related.length > 0 && (
        <PageSection title="You may also need">
          <ul className="grid grid-cols-2 gap-3 @3xl:grid-cols-4">
            {related.map((p) => (
              <li key={p.id}>
                <Link href={`/products/preview?id=${p.id}`} className="flex h-full flex-col gap-2 rounded-lg border border-border bg-surface p-3 hover:border-border-strong">
                  <Thumb src={p.mainImageUrl} icon={Package} fit="contain" className="aspect-square size-auto w-full" />
                  <span className="line-clamp-2 text-body font-semibold text-fg">{p.name}</span>
                  {p.pricing && <PriceBlock pricing={p.pricing} vatRate={product.vatRate} trade={trade} small />}
                </Link>
              </li>
            ))}
          </ul>
        </PageSection>
      )}
    </div>
  );
}

/** The product and its sub-products as choices, each with its own picture and price. */
function Family({ family, current, trade }) {
  return (
    <div className="mt-5">
      <h3 className="text-label text-fg">Choose an option</h3>
      <ul className="mt-2 grid grid-cols-1 gap-2 @md:grid-cols-2">
        {family.map((p) => {
          const active = p.id === current.id;
          return (
            <li key={p.id}>
              <Link
                href={`/products/preview?id=${p.id}`}
                aria-current={active ? 'true' : undefined}
                className={cn('flex h-full min-h-11 items-center gap-3 rounded-md border bg-surface p-2.5 transition-colors', active ? 'border-primary bg-primary-soft' : 'border-border hover:border-border-strong')}
              >
                <Thumb src={p.mainImageUrl} icon={Package} fit="contain" />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-caption font-semibold text-fg">{p.name}</span>
                  {p.pricing && <PriceBlock pricing={p.pricing} vatRate={current.vatRate} trade={trade} small />}
                  {p.stock?.status === 'OUT_OF_STOCK' && <span className="text-meta font-semibold text-danger">Out of stock</span>}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function PageSection({ title, children }) {
  return (
    <section className="mt-8">
      <h2 className="mb-3 text-section text-fg">{title}</h2>
      {children}
    </section>
  );
}
