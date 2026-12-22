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
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/States';
import { useAuth } from '@/lib/auth/AuthProvider';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { MAX_CATEGORY_DEPTH, flattenCategories } from '@/lib/catalogue';
import { cn } from '@/lib/cn';
import { formatInteger, formatPercent } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { duration, ease } from '@/lib/motion';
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
    caption: (d) => `${formatPercent(d.published, d.total)} live on the storefront`,
    captionTone: 'success',
  },
  { id: 'draft', label: 'Draft categories', value: (d) => d.extras?.draft ?? null, caption: () => 'Pending review & media' },
  { id: 'hidden', label: 'Hidden categories', value: (d) => d.hidden, caption: () => 'Out of the storefront navigation' },
  { id: 'archived', label: 'Archived categories', value: (d) => d.extras?.archived ?? null, caption: () => 'Retained for order history' },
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
    caption: (d) =>
      `${formatPercent(d.extras.categorisedProducts, d.extras.categorisedProducts + d.extras.uncategorisedProducts)} of all products`,
  },
  { id: 'featured', label: 'Featured on storefront', value: (d) => d.extras?.featured ?? null, caption: () => 'Pinned in the menu & home page' },
];

function withoutNode(nodes, id) {
  return nodes.filter((n) => n.id !== id).map((n) => ({ ...n, children: withoutNode(n.children ?? [], id) }));
}

/**
 * The category tree (GET /admin/catalogue/categories): at most three levels. Each
 * category lists the specifications its products have; subcategories inherit them.
 * Hidden categories stay out of the storefront navigation.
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
          hidden: flat.filter((c) => !c.isActive).length,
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
              <CategoryRow node={node} open={open} hasChildren={hasChildren} onToggle={() => onToggle(node.id)} {...actions} />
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

function CategoryRow({ node, open, hasChildren, onToggle, canEdit, canDelete, onAddChild, onEdit, onSpecs, onDelete }) {
  const indent = { 1: 'pl-1', 2: 'pl-6 sm:pl-9', 3: 'pl-11 sm:pl-17' }[node.depth];
  return (
    <div className={cn('flex flex-wrap items-center gap-x-2 gap-y-1 py-1 pr-2 sm:flex-nowrap', indent, node.depth > 1 && 'bg-bg/40')}>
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
            <span className="truncate text-body font-medium text-fg">{node.name}</span>
            {!node.isActive && <Badge>Hidden</Badge>}
          </p>
          <p className="truncate text-meta text-muted">
            <span className="font-mono">/{node.slug}</span> · {formatInteger(node.productCount)} {node.productCount === 1 ? 'product' : 'products'}
            {node.childCount > 0 && ` · ${node.childCount} ${node.childCount === 1 ? 'subcategory' : 'subcategories'}`}
          </p>
        </div>
      </div>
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
