'use client';

import { ChevronRight, FolderPlus, FolderTree, Package, Pencil, Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import { useMemo, useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { KpiGrid } from '@/components/ui/KpiCards';
import { PageHeader } from '@/components/layout/PageHeader';
import { TrendingPanels } from '@/components/screens/TrendingPanels';
import { SeriesChart } from '@/components/ui/Charts';
import { SelectField } from '@/components/ui/Field';
import { Panel } from '@/components/ui/Panel';
import { EmptyState, ErrorState, ListSkeleton, Skeleton } from '@/components/ui/States';
import { useAuth } from '@/lib/auth/AuthProvider';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { MAX_CATEGORY_DEPTH, flattenCategories } from '@/lib/catalogue';
import { cn } from '@/lib/cn';
import { formatInteger, formatMoney, formatMoneyCompact, formatMoneyShort } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { duration, ease } from '@/lib/motion';
import { ANALYTICS_AVAILABLE, analyticsService, SALES_PERIODS } from '@/lib/services/analytics';
import { taxonomyService } from '@/lib/services/catalogue';

import { CategoryDialog } from './CategoryDialog';
import { CategorySpecsDialog } from './CategorySpecsDialog';

const iconButton =
  'grid size-11 shrink-0 place-items-center rounded-md text-muted transition-colors hover:bg-surface-2 hover:text-fg';

const KPI_CARDS = [
  { id: 'total', label: 'Total categories', value: (d) => d.total, caption: () => `Across ${MAX_CATEGORY_DEPTH} hierarchy levels` },
  { id: 'main', label: 'Main categories', value: (d) => d.main, caption: () => 'Top-level storefront departments' },
  { id: 'sub', label: 'Subcategories', value: (d) => d.sub, caption: () => 'Level 2 product groupings' },
  { id: 'nested', label: 'Nested categories', value: (d) => d.nested, caption: () => 'Level 3 specialised branches' },
  {
    id: 'published',
    label: 'Published categories',
    value: (d) => d.published,
    caption: () => 'Live on the storefront',
    captionTone: 'success',
  },
  { id: 'draft', label: 'Draft categories', value: (d) => d.draft, caption: () => 'Not ready to show yet' },
  { id: 'hidden', label: 'Hidden categories', value: (d) => d.hidden, caption: () => 'Out of the storefront navigation' },
  { id: 'archived', label: 'Archived categories', value: (d) => d.archived, caption: () => 'Retained for order history' },
  { id: 'empty', label: 'Empty categories', value: (d) => d.empty, caption: () => '0 assigned products', captionTone: 'warning' },
  {
    id: 'uncategorised',
    label: 'Uncategorised products',
    value: (d) => d.extras?.uncategorisedProducts ?? null,
    caption: () => 'Need a category assigned',
    captionTone: 'warning',
  },
  {
    id: 'categorised',
    label: 'Categorised products',
    value: (d) => d.extras?.categorisedProducts ?? null,
    caption: () => 'Have a category',
  },
  { id: 'featured', label: 'Featured on storefront', value: (d) => d.featured, caption: () => 'Pinned in the menu & home page' },
];

function withoutNode(nodes, id) {
  return nodes.filter((n) => n.id !== id).map((n) => ({ ...n, children: withoutNode(n.children ?? [], id) }));
}

/**
 * The category tree (GET /admin/catalogue/categories): at most three levels. Each
 * category lists the specifications its products have; subcategories inherit them.
 * Hidden categories stay out of the storefront navigation. Revenue, product and
 * subcategory counts of a category include everything below it.
 */
export function CategoriesView() {
  const { can } = useAuth();
  const { toast, undoable } = useToast();
  const canEdit = can(PERMISSIONS.CATALOGUE_EDIT);
  const canDelete = can(PERMISSIONS.CATALOGUE_DELETE);
  const tree = useResource(() => taxonomyService.listCategories(), []);
  const [collapsed, setCollapsed] = useState(() => new Set());
  const [editing, setEditing] = useState(null); // { category } | { parent } | { root: true }
  const [specsFor, setSpecsFor] = useState(null);
  const [days, setDays] = useState('30');
  const sales = useResource(() => (ANALYTICS_AVAILABLE ? analyticsService.categories({ days: Number(days) }) : Promise.resolve(null)), [days, tree.data]);
  const salesById = useMemo(() => new Map((sales.data ?? []).map((s) => [s.id, s])), [sales.data]);

  function toggle(id) {
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function remove(category) {
    if (category.childCount || category.productCount) {
      toast({
        title: `“${category.name}” is in use`,
        description: `Move or delete its ${category.childCount} subcategories and take its ${category.productCount} products out of it first.`,
        tone: 'info',
        duration: 6000,
      });
      return;
    }
    tree.setData((nodes) => withoutNode(nodes, category.id));
    undoable({
      title: `Deleted ${category.name}`,
      onUndo: tree.reload,
      onCommit: () => taxonomyService.deleteCategory(category.id),
    });
  }

  const empty = tree.data?.length === 0;

  // KPI row: counts from the tree (whole list); the rest has no data in the API yet.
  const flat = useMemo(() => (tree.data ? flattenCategories(tree.data) : null), [tree.data]);
  const stamp = flat ? flat.map((c) => `${c.id}${c.isActive}${c.productCount}`).join() : '';
  const extras = useResource(() => taxonomyService.categoryExtras(), [stamp]);
  const kpiData =
    flat && (extras.data !== undefined || extras.error)
      ? {
          total: flat.length,
          main: flat.filter((c) => c.depth === 1).length,
          sub: flat.filter((c) => c.depth === 2).length,
          nested: flat.filter((c) => c.depth >= 3).length,
          published: flat.filter((c) => c.isActive).length,
          hidden: flat.filter((c) => !c.isActive && !c.hiddenReason).length,
          draft: flat.filter((c) => c.hiddenReason === 'DRAFT').length,
          archived: flat.filter((c) => c.hiddenReason === 'ARCHIVED').length,
          featured: flat.filter((c) => c.isFeatured).length,
          empty: flat.filter((c) => c.productCount === 0).length,
          extras: extras.data ?? null,
        }
      : undefined;

  return (
    <>
      <PageHeader
        title="Categories"
        description="Up to three levels. Each category decides which specifications its products have, and subcategories inherit them."
        actions={
          canEdit && (
            <Button icon={Plus} onClick={() => setEditing({ root: true })}>
              Add category
            </Button>
          )
        }
      />

      {!tree.error && <KpiGrid label="Category summary" cards={KPI_CARDS} initialCount={4} data={kpiData} />}

      {ANALYTICS_AVAILABLE && !empty && (
        <div className="mb-5 grid grid-cols-1 gap-4 lg:gap-5 xl:grid-cols-2">
          <Panel
            title="Revenue by category"
            description="Main categories, ex VAT"
            actions={<SelectField label="Period" hideLabel size="sm" value={days} onChange={(e) => setDays(e.target.value)} options={SALES_PERIODS} />}
          >
            {sales.error ? (
              <ErrorState error={sales.error} onRetry={sales.reload} />
            ) : sales.data ? (
              <SeriesChart
                points={sales.data.filter((s) => !s.parentId).map((s) => ({ label: s.name, value: Number(s.revenueExVat), display: formatMoney(s.revenueExVat) }))}
                axisFormat={formatMoneyCompact}
                caption="Revenue by main category"
                height="h-64"
              />
            ) : (
              <Skeleton className="h-64" />
            )}
          </Panel>
          <TrendingPanels show="categories" />
        </div>
      )}

      {tree.error ? (
        <ErrorState error={tree.error} onRetry={tree.reload} />
      ) : !tree.data ? (
        <ListSkeleton rows={6} />
      ) : empty ? (
        <EmptyState
          icon={FolderTree}
          title="No categories yet"
          description="Products need a primary category before they can be published."
          action={
            canEdit && (
              <Button icon={Plus} onClick={() => setEditing({ root: true })}>
                Add category
              </Button>
            )
          }
        />
      ) : (
        <div role="tree" aria-label="Categories" className="overflow-hidden rounded-lg border border-border bg-surface shadow-card">
          <Branch
            nodes={tree.data}
            sales={salesById}
            collapsed={collapsed}
            onToggle={toggle}
            canEdit={canEdit}
            canDelete={canDelete}
            onAddChild={(parent) => setEditing({ parent })}
            onEdit={(category) => setEditing({ category })}
            onSpecs={setSpecsFor}
            onDelete={remove}
          />
        </div>
      )}

      <CategoryDialog
        target={editing}
        tree={tree.data ?? []}
        onClose={() => setEditing(null)}
        onSaved={(saved, created) => {
          setEditing(null);
          tree.reload();
          toast({ title: created ? `Added ${saved.name}` : `Saved ${saved.name}`, tone: 'success' });
        }}
      />
      <CategorySpecsDialog category={specsFor} canEdit={canEdit} onClose={() => setSpecsFor(null)} />
    </>
  );
}

function Branch({ nodes, collapsed, onToggle, ...actions }) {
  return (
    <ul role="group" className="divide-y divide-border">
      <AnimatePresence initial={false}>
        {nodes.map((node) => {
          const open = !collapsed.has(node.id);
          const hasChildren = node.children?.length > 0;
          return (
            <motion.li
              key={node.id}
              role="treeitem"
              aria-expanded={hasChildren ? open : undefined}
              aria-level={node.depth}
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: duration.base, ease: ease.out }}
              className="overflow-hidden"
            >
              <CategoryRow node={node} sales={actions.sales.get(node.id)} open={open} hasChildren={hasChildren} onToggle={() => onToggle(node.id)} {...rowActions(actions)} />
              <AnimatePresence initial={false}>
                {hasChildren && open && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: duration.base, ease: ease.out }}
                    className="overflow-hidden border-t border-border"
                  >
                    <Branch nodes={node.children} collapsed={collapsed} onToggle={onToggle} {...actions} />
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.li>
          );
        })}
      </AnimatePresence>
    </ul>
  );
}

const rowActions = ({ sales: _sales, ...actions }) => actions;

function CategoryRow({ node, sales, open, hasChildren, onToggle, canEdit, canDelete, onAddChild, onEdit, onSpecs, onDelete }) {
  const indent = { 1: 'pl-1', 2: 'pl-6 sm:pl-9', 3: 'pl-11 sm:pl-17' }[node.depth];
  // Live counts cover the category itself; with sales figures they include the levels below.
  const products = sales?.productCount ?? node.productCount;
  const subcategories = sales?.subcategoryCount ?? node.childCount;
  return (
    <div className={cn('flex flex-wrap items-center gap-x-2 gap-y-1 py-1 pr-2 sm:flex-nowrap', indent, node.depth > 1 && 'bg-surface-2/40')}>
      <div className="flex min-w-0 flex-1 basis-60 items-center gap-1">
        {hasChildren ? (
          <button type="button" onClick={onToggle} aria-label={open ? `Collapse ${node.name}` : `Expand ${node.name}`} className={iconButton}>
            <ChevronRight aria-hidden className={cn('size-4 transition-transform duration-200', open && 'rotate-90')} />
          </button>
        ) : (
          <span aria-hidden className="size-11 shrink-0" />
        )}
        <div className="min-w-0 flex-1 py-1.5">
          <p className="flex flex-wrap items-center gap-1.5">
            <span className="truncate text-body font-semibold text-fg">{node.name}</span>
            {!node.isActive && <Badge>{{ DRAFT: 'Draft', ARCHIVED: 'Archived' }[node.hiddenReason] ?? 'Hidden'}</Badge>}
            {node.isFeatured && <Badge tone="info">Featured</Badge>}
          </p>
          <p className="truncate text-meta text-muted">
            <span className="font-semibold text-fg">{formatInteger(products)}</span> {products === 1 ? 'product' : 'products'}
            {subcategories > 0 && (
              <>
                {' · '}
                <span className="font-semibold text-fg">{subcategories}</span> {subcategories === 1 ? 'subcategory' : 'subcategories'}
              </>
            )}
            <span className="font-mono"> · /{node.slug}</span>
          </p>
        </div>
      </div>
      {sales && (
        <div className="w-28 shrink-0 text-right max-sm:ml-12 max-sm:flex max-sm:w-auto max-sm:items-baseline max-sm:gap-2 sm:pr-2">
          <p title={`${formatMoney(sales.revenueExVat)} ex VAT`} className="font-display text-amount text-fg tabular-nums">
            <span className="sr-only">Revenue </span>
            {formatMoneyShort(sales.revenueExVat)}
          </p>
          {Number(sales.revenueExVat) === 0 && <span className="text-meta text-muted">No sales</span>}
        </div>
      )}
      <div className="ml-auto flex shrink-0 items-center">
        <Link href={`/products?category=${node.id}`} aria-label={`Products in ${node.name}`} title="Products" className={iconButton}>
          <Package aria-hidden className="size-4" />
        </Link>
        <button type="button" onClick={() => onSpecs(node)} aria-label={`Specifications of ${node.name}`} title="Specifications" className={iconButton}>
          <SlidersHorizontal aria-hidden className="size-4" />
        </button>
        {canEdit && node.depth < MAX_CATEGORY_DEPTH && (
          <button type="button" onClick={() => onAddChild(node)} aria-label={`Add a subcategory to ${node.name}`} title="Add subcategory" className={iconButton}>
            <FolderPlus aria-hidden className="size-4" />
          </button>
        )}
        {canEdit && (
          <button type="button" onClick={() => onEdit(node)} aria-label={`Edit ${node.name}`} title="Edit" className={iconButton}>
            <Pencil aria-hidden className="size-4" />
          </button>
        )}
        {canDelete && (
          <button type="button" onClick={() => onDelete(node)} aria-label={`Delete ${node.name}`} title="Delete" className={cn(iconButton, 'hover:text-danger')}>
            <Trash2 aria-hidden className="size-4" />
          </button>
        )}
      </div>
    </div>
  );
}
