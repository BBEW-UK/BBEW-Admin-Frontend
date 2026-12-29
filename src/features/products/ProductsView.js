'use client';

import { Archive, ChartColumn, ChevronRight, Download, FileUp, Package, PackageSearch, Plus, Search, Send, Trash2, Undo2 } from 'lucide-react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useLayoutEffect, useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import { TrendingPanels } from '@/components/screens/TrendingPanels';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { SelectField, TextField } from '@/components/ui/Field';
import { KpiGrid } from '@/components/ui/KpiCards';
import { Pagination } from '@/components/ui/Pagination';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/States';
import { Tabs } from '@/components/ui/Tabs';
import { Thumb } from '@/components/ui/Thumb';
import { errorMessage } from '@/lib/api/errors';
import { useAuth } from '@/lib/auth/AuthProvider';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { BULK_LIMIT, VISIBILITIES, VISIBILITY_LABELS, categoryOptions, todayStamp } from '@/lib/catalogue';
import { cn } from '@/lib/cn';
import { saveBlob } from '@/lib/download';
import { formatDate, formatInteger, formatMoney, formatMoneyShort } from '@/lib/format';
import { useDebouncedValue } from '@/lib/hooks/useDebouncedValue';
import { usePagedResource } from '@/lib/hooks/usePagedResource';
import { useCursorPages } from '@/lib/hooks/usePages';
import { useResource } from '@/lib/hooks/useResource';
import { useTaxonomy } from '@/lib/hooks/useTaxonomy';
import { duration, ease, spring } from '@/lib/motion';
import { ANALYTICS_AVAILABLE } from '@/lib/services/analytics';
import { MERCHANDISING_FEATURES, PRODUCT_LIST_FEATURES, productsService } from '@/lib/services/catalogue';

import { BulkDialog } from './BulkDialog';
import { SalesOverviewDialog } from './SalesOverview';

const STATUS_TABS = [
  { value: 'ALL', label: 'All' },
  { value: 'PUBLISHED', label: 'Published' },
  { value: 'DRAFT', label: 'Drafts' },
  { value: 'ARCHIVED', label: 'Archived' },
];

const NO_FILTERS = { visibility: 'ALL', brandId: '', categoryId: '', tagId: '' };

/**
 * Products (GET /admin/catalogue/products), newest first, 25 per page. Search covers the
 * name, SKU and part number; the category filter includes subcategories. Selecting rows
 * opens bulk actions (up to 500 products): publish, unpublish, archive, visibility,
 * brand, tags, categories, sponsoring, discount and VAT; or shows the selected products'
 * sales overview. The status, stock and price columns follow the client review
 * (ADR 0016); stock and price are hidden in live mode until the list has them.
 */
export function ProductsView() {
  const { can } = useAuth();
  const { toast, undoable } = useToast();
  const canDelete = can(PERMISSIONS.CATALOGUE_DELETE);
  const canEdit = can(PERMISSIONS.CATALOGUE_EDIT);
  const canPublish = can(PERMISSIONS.CATALOGUE_PUBLISH);
  const canBulk = canEdit || canPublish || ANALYTICS_AVAILABLE;

  // `?category=<id>` and `?status=` open the list filtered (design 68, links from categories).
  const params = useSearchParams();
  const [status, setStatus] = useState(() => (['PUBLISHED', 'DRAFT', 'ARCHIVED'].includes(params.get('status')) ? params.get('status') : 'ALL'));
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState(() => ({ ...NO_FILTERS, categoryId: params.get('category') ?? '' }));
  const term = useDebouncedValue(search.trim(), 350);
  const lookups = useTaxonomy({ categories: true, brands: true, tags: true });

  const products = usePagedResource(
    (cursor) =>
      productsService.list({
        q: term || undefined,
        status,
        visibility: filters.visibility,
        brandId: filters.brandId || undefined,
        categoryId: filters.categoryId || undefined,
        tagId: filters.tagId || undefined,
        cursor,
      }),
    [term, status, filters.visibility, filters.brandId, filters.categoryId, filters.tagId],
  );

  // Selection belongs to the current filters; it resets when they change or the page hides.
  const [selected, setSelected] = useState(() => new Set());
  const filterKey = JSON.stringify([term, status, filters]);
  const [lastKey, setLastKey] = useState(filterKey);
  if (filterKey !== lastKey) {
    setLastKey(filterKey);
    setSelected(new Set());
  }
  const [overview, setOverview] = useState(false);
  useLayoutEffect(
    () => () => {
      setSelected(new Set());
      setOverview(false);
    },
    [],
  );

  const [bulk, setBulk] = useState(null);
  const [exporting, setExporting] = useState(false);

  const items = products.items ?? [];
  // Recount after status changes, bulk edits and deletes in the loaded list.
  const stamp = items.map((p) => `${p.status}${p.visibility}`).join();
  const kpis = useResource(() => productsService.summary(), [stamp]);
  // The summary counts the whole catalogue, so its counts only fit while nothing narrows the list.
  const narrowed = Boolean(term) || JSON.stringify(filters) !== JSON.stringify(NO_FILTERS);
  const counts = !narrowed && kpis.data ? { ALL: kpis.data.total, PUBLISHED: kpis.data.published, DRAFT: kpis.data.draft, ARCHIVED: kpis.data.archived } : {};
  const pages = useCursorPages(products, { resetKey: filterKey, total: counts[status] });
  const shown = pages.rows ?? [];
  const allSelected = shown.length > 0 && shown.every((p) => selected.has(p.id));
  const someSelected = selected.size > 0 && !allSelected;
  const filtered = narrowed || status !== 'ALL';

  function toggle(id) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else if (next.size < BULK_LIMIT) next.add(id);
      return next;
    });
  }

  function toggleAll() {
    // The rows shown; a selection on other pages is kept.
    setSelected((current) => {
      const next = new Set(current);
      for (const { id } of shown) {
        if (allSelected) next.delete(id);
        else if (next.size < BULK_LIMIT) next.add(id);
      }
      return next;
    });
  }

  /** Drafts only; the API refuses drafts that were published before (they are archived instead). */
  function remove(product) {
    const index = items.findIndex((p) => p.id === product.id);
    products.setItems((list) => list.filter((p) => p.id !== product.id));
    setSelected((current) => {
      const next = new Set(current);
      next.delete(product.id);
      return next;
    });
    undoable({
      title: `Deleted ${product.sku}`,
      description: product.name,
      onUndo: () =>
        products.setItems((list) => {
          if (list.some((p) => p.id === product.id)) return list;
          const next = [...list];
          next.splice(Math.min(index, next.length), 0, product);
          return next;
        }),
      onCommit: () => productsService.remove(product.id),
    });
  }

  async function exportCsv() {
    setExporting(true);
    try {
      const blob = await productsService.exportCsv({ status: status === 'ALL' ? undefined : status });
      const suffix = status === 'ALL' ? '' : `-${status.toLowerCase()}`;
      saveBlob(blob, `bbew-products${suffix}-${todayStamp()}.csv`);
    } catch (error) {
      toast({ title: 'Export failed', description: errorMessage(error), tone: 'danger' });
    } finally {
      setExporting(false);
    }
  }

  const setFilter = (name) => (e) => setFilters((f) => ({ ...f, [name]: e.target.value }));

  /** Status cards switch the status tab; selecting the shown one again goes back to All. */
  const statusCard = (statusValue) => ({
    onSelect: () => setStatus(status === statusValue ? 'ALL' : statusValue),
    selected: status === statusValue,
  });

  const kpiCards = [
    {
      id: 'total',
      label: 'Total product listings',
      value: (d) => d.total,
      caption: (d) => `Parent records · ${formatInteger(d.subProducts)} variants`,
      onSelect: () => {
        setStatus('ALL');
        setFilters(NO_FILTERS);
        setSearch('');
      },
    },
    {
      id: 'published',
      label: 'Published products',
      value: (d) => d.published,
      caption: (d) => (d.publishedPublic == null ? 'On the storefront' : `${formatInteger(d.publishedPublic)} public · ${formatInteger(d.published - d.publishedPublic)} trade or restricted`),
      ...statusCard('PUBLISHED'),
    },
    {
      id: 'stock',
      label: 'Stock exceptions',
      value: (d) => (d.lowStock == null ? null : d.lowStock + d.outOfStock),
      caption: (d) => `${formatInteger(d.lowStock)} low stock · ${formatInteger(d.outOfStock)} out of stock`,
      captionTone: 'warning',
    },
    {
      id: 'trade',
      label: 'Trade-enabled products',
      value: (d) => d.tradeEnabled,
      caption: (d) => `${formatInteger(d.onOffer)} on offer · ${formatInteger(d.uncategorised)} uncategorised`,
    },
    { id: 'draft', label: 'Draft products', value: (d) => d.draft, caption: () => 'Not on the storefront yet', ...statusCard('DRAFT') },
    { id: 'archived', label: 'Archived', value: (d) => d.archived, caption: () => 'Kept for order history', ...statusCard('ARCHIVED') },
    { id: 'with-sub', label: 'With sub-products', value: (d) => d.withSubProducts, caption: () => 'Parents with variants' },
    { id: 'sub', label: 'Total sub-products', value: (d) => d.subProducts, caption: () => 'Tracked apart from the listing limit' },
    { id: 'offer', label: 'Products on offer', value: (d) => d.onOffer, caption: () => 'Running promotions' },
    { id: 'sponsored', label: 'Sponsored', value: (d) => d.sponsored, caption: () => 'Promoted placements' },
    {
      id: 'capacity',
      label: 'Catalogue capacity',
      value: (d) => (d.capacity ? `${formatInteger(d.total)} / ${formatInteger(d.capacity)}` : null),
      caption: (d) => `${formatInteger(d.capacity - d.total)} left`,
    },
  ];

  return (
    <>
      <PageHeader
        title="Products"
        description="Manage catalogue listings, prices and stock."
        actions={
          // Phones: the buttons share the full width.
          <div className="flex w-full flex-wrap gap-2 *:flex-1 sm:w-auto sm:*:flex-none">
            {can(PERMISSIONS.CATALOGUE_EXPORT) && (
              <Button variant="secondary" icon={Download} loading={exporting} onClick={exportCsv}>
                Export CSV
              </Button>
            )}
            {can(PERMISSIONS.CATALOGUE_IMPORTS_SUBMIT) && (
              <Button variant="secondary" icon={FileUp} href="/imports">
                Import
              </Button>
            )}
            {canEdit && (
              <Button icon={Plus} href="/products/new">
                Add product
              </Button>
            )}
          </div>
        }
      />

      <KpiGrid
        label="Catalogue summary"
        cards={kpiCards}
        initialCount={4}
        data={kpis.data}
        error={kpis.error}
        onRetry={kpis.reload}
      />

      <TrendingPanels className="mb-5" />

      <div className="mb-2 flex flex-col gap-2 xl:flex-row">
        <TextField
          className="min-w-0 xl:flex-1"
          aria-label="Search products"
          type="search"
          icon={Search}
          placeholder="Search name, SKU or part number"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4 xl:*:w-39">
          <SelectField
            label="Visibility"
            hideLabel
            value={filters.visibility}
            onChange={setFilter('visibility')}
            options={[{ value: 'ALL', label: 'Any visibility' }, ...VISIBILITIES.filter((v) => v !== 'RESTRICTED').map((v) => ({ value: v, label: VISIBILITY_LABELS[v] }))]}
          />
          <SelectField
            label="Category"
            hideLabel
            value={filters.categoryId}
            onChange={setFilter('categoryId')}
            options={[{ value: '', label: 'Any category' }, ...categoryOptions(lookups.flatCategories)]}
          />
          <SelectField
            label="Brand"
            hideLabel
            value={filters.brandId}
            onChange={setFilter('brandId')}
            options={[{ value: '', label: 'Any brand' }, ...(lookups.brands.data ?? []).map((b) => ({ value: b.id, label: b.name }))]}
          />
          <SelectField
            label="Tag"
            hideLabel
            value={filters.tagId}
            onChange={setFilter('tagId')}
            options={[{ value: '', label: 'Any tag' }, ...(lookups.tags.data ?? []).map((t) => ({ value: t.id, label: t.name }))]}
          />
        </div>
      </div>
      <Tabs
        tabs={STATUS_TABS.map((s) => ({ ...s, count: counts[s.value] }))}
        value={status}
        onChange={setStatus}
        ariaLabel="Product status"
        variant="underline"
        fullWidth
        className="mb-3"
      />

      {products.error ? (
        <ErrorState error={products.error} onRetry={products.reload} />
      ) : !products.items || products.loading ? (
        <ListSkeleton rows={6} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={PackageSearch}
          title={filtered ? 'No products match' : 'No products yet'}
          description={filtered ? 'Try another search, or clear the filters.' : 'Add a product, or upload a CSV file to create many at once.'}
          action={
            !filtered &&
            canEdit && (
              <Button icon={Plus} href="/products/new">
                Add product
              </Button>
            )
          }
        />
      ) : (
        <>
          {/* The bulk checkbox, and from `xl` the column names; widths match ProductRow. */}
          <div className={cn('mb-1 flex min-h-11 items-center gap-1 border-x border-transparent pr-3 text-meta text-muted', !canBulk && 'max-xl:hidden xl:pl-3')}>
            {canBulk && (
              <Checkbox
                aria-label={allSelected ? 'Clear the selection' : 'Select every product shown'}
                checked={allSelected}
                indeterminate={someSelected}
                onChange={toggleAll}
              />
            )}
            <span className="min-w-0 flex-1">
              {canBulk && (selected.size ? `${selected.size} selected${selected.size >= BULK_LIMIT ? ' (the most at once)' : ''}` : 'Select products for an overview or bulk changes')}
            </span>
            <span aria-hidden className="hidden items-center gap-4 font-semibold xl:flex">
              <span className={COLUMNS.status}>Status</span>
              {PRODUCT_LIST_FEATURES.priceAndStock && (
                <>
                  <span className={COLUMNS.stock}>Stock</span>
                  <span className={COLUMNS.price}>Price incl. VAT</span>
                </>
              )}
              <span className="w-5" />
            </span>
            {canDelete && <span aria-hidden className="hidden w-14 xl:block" />}
          </div>
          <LayoutGroup>
            <ul id="products-list" className="flex flex-col gap-2">
              <AnimatePresence initial={false}>
                {pages.rows.map((product) => (
                  <ProductRow
                    key={product.id}
                    product={product}
                    selectable={canBulk}
                    selected={selected.has(product.id)}
                    onToggle={() => toggle(product.id)}
                    canDelete={canDelete}
                    onDelete={canDelete && product.status === 'DRAFT' ? () => remove(product) : null}
                  />
                ))}
              </AnimatePresence>
            </ul>
          </LayoutGroup>
          <Pagination {...pages.pagination} label="Products" controls="products-list" />
        </>
      )}

      <BulkBar
        count={selected.size}
        canEdit={canEdit}
        canPublish={canPublish}
        onAction={setBulk}
        onOverview={() => setOverview(true)}
        onClear={() => setSelected(new Set())}
      />

      <SalesOverviewDialog open={overview} ids={[...selected]} onClose={() => setOverview(false)} />

      <BulkDialog
        action={bulk}
        productIds={[...selected]}
        products={items}
        lookups={lookups}
        onClose={() => setBulk(null)}
        onDone={(result) => {
          products.reload();
          setSelected(new Set(result.failed.map((f) => f.productId)));
        }}
      />
    </>
  );
}

/** Desktop column widths, shared by the header line and the rows. */
const COLUMNS = { status: 'w-36 shrink-0', stock: 'w-24 shrink-0 text-right', price: 'w-28 shrink-0 text-right' };

const STOCK = {
  IN_STOCK: { label: 'In stock', className: 'text-success' },
  LOW_STOCK: { label: 'Low stock', className: 'text-warning' },
  OUT_OF_STOCK: { label: 'Out of stock', className: 'text-danger' },
};

function ProductBadges({ product, className }) {
  return (
    <span className={cn('flex flex-wrap items-center gap-1.5', className)}>
      <StatusBadge status={product.status} />
      {product.visibility !== 'PUBLIC' && <StatusBadge status={product.visibility} label={VISIBILITY_LABELS[product.visibility]} />}
      {product.sponsored && <Badge tone="info">Sponsored</Badge>}
      {product.discountPercent && <Badge tone="primary">{product.discountPercent}% off</Badge>}
    </span>
  );
}

/** The price customers pay now, with the usual one struck through while the product is discounted. */
function ListPrice({ product }) {
  if (!product.priceIncVat) return '—';
  const now = product.salePriceIncVat ?? product.priceIncVat;
  return (
    <>
      {product.salePriceIncVat && <s className="block text-meta font-[450] text-muted">{formatMoneyShort(product.priceIncVat)}</s>}
      <span title={formatMoney(now)}>{formatMoneyShort(now)}</span>
    </>
  );
}

// AnimatePresence may pass a ref; React 19 delivers it as a prop. The row animates its
// layout and exit; its small controls must not (docs/known-issues.md, motion 15.0.2).
function ProductRow({ product, selectable, selected, onToggle, canDelete, onDelete, ref }) {
  const { stock } = product;
  const price = <ListPrice product={product} />;
  return (
    <motion.li
      ref={ref}
      layout
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, x: -40, transition: { duration: 0.2 } }}
      transition={spring.layout}
      className={cn(
        'flex items-center gap-1 rounded-lg border bg-surface pr-3 shadow-card transition-colors',
        selected ? 'border-primary' : 'border-border hover:border-border-strong',
        !selectable && 'pl-3',
      )}
    >
      {selectable && <Checkbox aria-label={`Select ${product.name}`} checked={selected} onChange={onToggle} />}
      <Link
        href={`/products/view?id=${product.id}`}
        className="flex min-w-0 flex-1 items-center gap-3 py-3 transition-transform duration-100 ease-out active:scale-[0.99] xl:gap-4"
      >
        <Thumb src={product.mainImageUrl} icon={Package} className="max-xl:self-start xl:size-14" />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-body font-semibold text-fg xl:line-clamp-1">{product.name}</span>
          <span className="block truncate text-meta text-muted">
            <span className="font-mono">{product.sku}</span>
            {product.brand && ` · ${product.brand.name}`}
            {` · ${product.primaryCategory?.name ?? 'No category'}`}
          </span>
          <span className="hidden text-meta text-muted xl:block">Updated {formatDate(product.updatedAt)}</span>

          {/* Phones, tablets and small laptops: the columns become lines under the name. */}
          <ProductBadges product={product} className="mt-1.5 xl:hidden" />
          {stock && (
            <span className="mt-2 flex flex-wrap items-baseline justify-between gap-x-3 xl:hidden">
              <span className={cn('text-meta font-semibold tabular-nums', STOCK[stock.status].className)}>
                {STOCK[stock.status].label}
                {stock.available > 0 && ` · ${formatInteger(stock.available)}`}
              </span>
              <span className="font-display text-amount text-fg tabular-nums">{price}</span>
            </span>
          )}
        </span>

        <ProductBadges product={product} className={cn(COLUMNS.status, 'max-xl:hidden')} />
        {stock && (
          <>
            <span className={cn(COLUMNS.stock, 'max-xl:hidden')}>
              <span className="block font-display text-amount text-fg tabular-nums">{formatInteger(stock.available)}</span>
              <span className={cn('block text-meta font-semibold', STOCK[stock.status].className)}>{STOCK[stock.status].label}</span>
            </span>
            <span className={cn(COLUMNS.price, 'font-display text-amount text-fg tabular-nums max-xl:hidden')}>{price}</span>
          </>
        )}
        <ChevronRight aria-hidden className="hidden size-5 shrink-0 text-subtle sm:block" />
      </Link>
      {canDelete && (
        // An empty slot keeps the columns in line on desktop; only drafts can be deleted.
        <span className={cn('w-14 shrink-0 justify-end', onDelete ? 'flex' : 'hidden xl:flex')}>
          {onDelete && (
            <button
              type="button"
              aria-label={`Delete ${product.name}`}
              title="Delete draft"
              onClick={onDelete}
              className="grid size-11 place-items-center rounded-md border border-border bg-surface text-danger transition-colors hover:border-danger hover:bg-danger-soft"
            >
              <Trash2 aria-hidden className="size-[18px]" />
            </button>
          )}
        </span>
      )}
    </motion.li>
  );
}

const STATUS_ACTIONS = [
  { kind: 'PUBLISHED', label: 'Publish', icon: Send },
  { kind: 'DRAFT', label: 'Unpublish', icon: Undo2 },
  { kind: 'ARCHIVED', label: 'Archive', icon: Archive },
];
const EDIT_ACTIONS = [
  MERCHANDISING_FEATURES.sponsored && { kind: 'SET_SPONSORED', label: 'Sponsor' },
  MERCHANDISING_FEATURES.discount && { kind: 'SET_DISCOUNT', label: 'Discount' },
  { kind: 'SET_VISIBILITY', label: 'Visibility' },
  { kind: 'SET_VAT', label: 'VAT on / off' },
  { kind: 'SET_BRAND', label: 'Brand' },
  { kind: 'ADD_TAGS', label: 'Add tags' },
  { kind: 'REMOVE_TAGS', label: 'Remove tags' },
  { kind: 'ADD_CATEGORIES', label: 'Add categories' },
  { kind: 'REMOVE_CATEGORIES', label: 'Remove categories' },
].filter(Boolean);

/** Sticky bar with the bulk actions, shown while products are selected. */
function BulkBar({ count, canEdit, canPublish, onAction, onOverview, onClear }) {
  return (
    <AnimatePresence>
      {count > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 24 }}
          transition={{ duration: duration.base, ease: ease.out }}
          className="sticky z-30 mt-4 rounded-xl border border-border bg-surface p-2 shadow-pop"
          style={{ bottom: 'calc(var(--toast-offset, 0px) + env(safe-area-inset-bottom) + 0.75rem)' }}
          role="region"
          aria-label="Bulk actions"
        >
          {/* Phones: the count and Clear on one line, the actions on their own below. */}
          <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
            <p className="mr-auto shrink-0 pl-2 sm:mr-0 text-body font-semibold text-fg">{count} selected</p>
            <div className="scrollbar-none flex gap-1.5 overflow-x-auto max-sm:order-last max-sm:w-full sm:min-w-0 sm:flex-1">
              {ANALYTICS_AVAILABLE && (
                <Button size="sm" icon={ChartColumn} onClick={onOverview}>
                  Overview
                </Button>
              )}
              {canPublish &&
                STATUS_ACTIONS.map((a) => (
                  <Button key={a.kind} size="sm" variant="secondary" icon={a.icon} onClick={() => onAction(a.kind)}>
                    {a.label}
                  </Button>
                ))}
              {canEdit &&
                EDIT_ACTIONS.map((a) => (
                  <Button key={a.kind} size="sm" variant="secondary" onClick={() => onAction(a.kind)}>
                    {a.label}
                  </Button>
                ))}
            </div>
            <Button size="sm" variant="ghost" onClick={onClear}>
              Clear
            </Button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
