'use client';

import { Archive, ChevronRight, Download, FileUp, Package, PackageSearch, Plus, Search, Send, Trash2, Undo2 } from 'lucide-react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useLayoutEffect, useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { ExpandingButton } from '@/components/ui/ExpandingButton';
import { SelectField, TextField } from '@/components/ui/Field';
import { KpiGrid } from '@/components/ui/KpiCards';
import { EmptyState, ErrorState, ListSkeleton, LoadMore } from '@/components/ui/States';
import { Tabs } from '@/components/ui/Tabs';
import { Thumb } from '@/components/ui/Thumb';
import { errorMessage } from '@/lib/api/errors';
import { useAuth } from '@/lib/auth/AuthProvider';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { BULK_LIMIT, VISIBILITIES, VISIBILITY_LABELS, categoryOptions, todayStamp } from '@/lib/catalogue';
import { cn } from '@/lib/cn';
import { saveBlob } from '@/lib/download';
import { formatDate, formatInteger, formatPercent } from '@/lib/format';
import { useDebouncedValue } from '@/lib/hooks/useDebouncedValue';
import { usePagedResource } from '@/lib/hooks/usePagedResource';
import { useResource } from '@/lib/hooks/useResource';
import { useTaxonomy } from '@/lib/hooks/useTaxonomy';
import { duration, ease, spring } from '@/lib/motion';
import { productsService } from '@/lib/services/catalogue';

import { BulkDialog } from './BulkDialog';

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
 * brand, tags and categories. Prices and stock come with the pricing and inventory
 * phases.
 */
export function ProductsView() {
  const { can } = useAuth();
  const { toast, undoable } = useToast();
  const canDelete = can(PERMISSIONS.CATALOGUE_DELETE);
  const canEdit = can(PERMISSIONS.CATALOGUE_EDIT);
  const canPublish = can(PERMISSIONS.CATALOGUE_PUBLISH);
  const canBulk = canEdit || canPublish;

  // `?category=<id>` and `?status=` open the list filtered (design 68, links from categories).
  const params = useSearchParams();
  const [status, setStatus] = useState(() => (['PUBLISHED', 'DRAFT', 'ARCHIVED'].includes(params.get('status')) ? params.get('status') : 'ALL'));
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState(() => ({ ...NO_FILTERS, categoryId: params.get('category') ?? '' }));
  const term = useDebouncedValue(search.trim(), 350);
  const lookups = useTaxonomy({ categories: true, brands: true, tags: true, ranges: canEdit });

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
  useLayoutEffect(() => () => setSelected(new Set()), []);

  const [bulk, setBulk] = useState(null);
  const [exporting, setExporting] = useState(false);

  const items = products.items ?? [];
  const allSelected = items.length > 0 && items.every((p) => selected.has(p.id));
  const someSelected = selected.size > 0 && !allSelected;
  const filtered = term || status !== 'ALL' || JSON.stringify(filters) !== JSON.stringify(NO_FILTERS);

  function toggle(id) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else if (next.size < BULK_LIMIT) next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(items.slice(0, BULK_LIMIT).map((p) => p.id)));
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

  // Recount after status changes, bulk edits and deletes in the loaded list.
  const stamp = items.map((p) => `${p.status}${p.visibility}`).join();
  const kpis = useResource(() => productsService.summary(), [stamp]);

  /** Status cards switch the status tab; selecting the shown one again goes back to All. */
  const statusCard = (statusValue) => ({
    onSelect: () => setStatus(status === statusValue ? 'ALL' : statusValue),
    selected: status === statusValue,
  });

  const kpiCards = [
    {
      id: 'total',
      label: 'Total product listings',
      tone: 'accent',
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
      caption: (d) => `${formatInteger(d.publishedPublic)} public · ${formatInteger(d.published - d.publishedPublic)} trade or restricted`,
      ...statusCard('PUBLISHED'),
    },
    {
      id: 'stock',
      label: 'Stock exceptions',
      value: (d) => d.lowStock + d.outOfStock,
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
      tone: 'signature',
      value: (d) => (d.capacity ? `${formatInteger(d.total)} / ${formatInteger(d.capacity)}` : null),
      caption: (d) => `${formatPercent(d.total, d.capacity)} used · ${formatInteger(d.capacity - d.total)} left`,
    },
  ];

  return (
    <>
      <PageHeader
        title="Products"
        description="Create, publish and archive catalogue items. Prices and stock arrive with the pricing and inventory phases."
        actions={
          <>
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
          </>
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

      <div className="mb-4 flex flex-col gap-3">
        <TextField
          aria-label="Search products"
          type="search"
          icon={Search}
          placeholder="Search name, SKU or part number"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <SelectField
            label="Visibility"
            hideLabel
            value={filters.visibility}
            onChange={setFilter('visibility')}
            options={[{ value: 'ALL', label: 'Any visibility' }, ...VISIBILITIES.map((v) => ({ value: v, label: VISIBILITY_LABELS[v] }))]}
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
        <Tabs tabs={STATUS_TABS} value={status} onChange={setStatus} ariaLabel="Product status" variant="underline" />
      </div>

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
          {canBulk && (
            <div className="mb-1 flex items-center gap-1 px-1">
              <Checkbox
                aria-label={allSelected ? 'Clear the selection' : 'Select every product shown'}
                checked={allSelected}
                indeterminate={someSelected}
                onChange={toggleAll}
              />
              <span className="text-meta text-muted">
                {selected.size ? `${selected.size} selected` : `Select products for bulk changes (up to ${BULK_LIMIT})`}
              </span>
            </div>
          )}
          <LayoutGroup>
            <ul className="flex flex-col gap-2">
              <AnimatePresence initial={false}>
                {items.map((product) => (
                  <ProductRow
                    key={product.id}
                    product={product}
                    selectable={canBulk}
                    selected={selected.has(product.id)}
                    onToggle={() => toggle(product.id)}
                    onDelete={canDelete && product.status === 'DRAFT' ? () => remove(product) : null}
                  />
                ))}
              </AnimatePresence>
            </ul>
          </LayoutGroup>
          <LoadMore hasMore={products.hasMore} loading={products.loadingMore} error={products.loadMoreError} onLoadMore={products.loadMore} />
        </>
      )}

      <BulkBar
        count={selected.size}
        canEdit={canEdit}
        canPublish={canPublish}
        onAction={setBulk}
        onClear={() => setSelected(new Set())}
      />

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

// AnimatePresence may pass a ref; React 19 delivers it as a prop. The row animates its
// layout and exit; its small controls must not (docs/known-issues.md, motion 15.0.2).
function ProductRow({ product, selectable, selected, onToggle, onDelete, ref }) {
  return (
    <motion.li
      ref={ref}
      layout
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, x: -40, transition: { duration: 0.2 } }}
      transition={spring.layout}
      className={cn(
        'flex items-center gap-1 rounded-lg border bg-surface pr-2 shadow-card transition-colors',
        selected ? 'border-primary' : 'border-border',
        !selectable && 'pl-3',
      )}
    >
      {selectable && <Checkbox aria-label={`Select ${product.name}`} checked={selected} onChange={onToggle} />}
      <Link
        href={`/products/edit?id=${product.id}`}
        className="flex min-w-0 flex-1 items-center gap-3 py-3 transition-transform duration-100 ease-out active:scale-[0.99]"
      >
        <Thumb src={product.mainImageUrl} icon={Package} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-body font-medium text-fg">{product.name}</span>
          <span className="block truncate text-meta text-muted">
            <span className="font-mono">{product.sku}</span>
            {product.brand && ` · ${product.brand.name}`}
            {` · ${product.primaryCategory?.name ?? 'No category'}`}
          </span>
          <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <StatusBadge status={product.status} />
            {product.visibility !== 'PUBLIC' && (
              <StatusBadge status={product.visibility} label={VISIBILITY_LABELS[product.visibility]} />
            )}
            <span className="text-meta text-subtle">Updated {formatDate(product.updatedAt)}</span>
          </span>
        </span>
        <ChevronRight aria-hidden className="size-5 shrink-0 text-subtle" />
      </Link>
      {onDelete && <ExpandingButton icon={Trash2} label="Delete" tone="danger" size="sm" onClick={onDelete} />}
    </motion.li>
  );
}

const STATUS_ACTIONS = [
  { kind: 'PUBLISHED', label: 'Publish', icon: Send },
  { kind: 'DRAFT', label: 'Unpublish', icon: Undo2 },
  { kind: 'ARCHIVED', label: 'Archive', icon: Archive },
];
const EDIT_ACTIONS = [
  { kind: 'SET_VISIBILITY', label: 'Visibility' },
  { kind: 'SET_BRAND', label: 'Brand' },
  { kind: 'ADD_TAGS', label: 'Add tags' },
  { kind: 'REMOVE_TAGS', label: 'Remove tags' },
  { kind: 'ADD_CATEGORIES', label: 'Add categories' },
  { kind: 'REMOVE_CATEGORIES', label: 'Remove categories' },
];

/** Sticky bar with the bulk actions, shown while products are selected. */
function BulkBar({ count, canEdit, canPublish, onAction, onClear }) {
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
          <div className="flex items-center gap-2">
            <p className="shrink-0 pl-2 text-body font-medium text-fg">{count} selected</p>
            <div className="scrollbar-none flex flex-1 gap-1.5 overflow-x-auto">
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
