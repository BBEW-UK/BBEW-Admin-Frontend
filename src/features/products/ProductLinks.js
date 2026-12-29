'use client';

import { ArrowDown, ArrowUp, Link2, Plus, Search, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { ProductCell } from '@/components/screens/ProductCell';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { SelectField, TextField } from '@/components/ui/Field';
import { Spinner } from '@/components/ui/Spinner';
import { errorMessage } from '@/lib/api/errors';
import { MAX_RELATIONS, RELATION_LABELS, RELATION_TYPES } from '@/lib/catalogue';
import { formatMoney } from '@/lib/format';
import { useDebouncedValue } from '@/lib/hooks/useDebouncedValue';
import { useResource } from '@/lib/hooks/useResource';
import { cn } from '@/lib/cn';
import { duration } from '@/lib/motion';
import { productsService } from '@/lib/services/catalogue';

const iconButton =
  'grid size-11 shrink-0 place-items-center rounded-md text-muted transition-colors hover:bg-surface-2 hover:text-fg disabled:pointer-events-none disabled:opacity-40';

const typeOptions = RELATION_TYPES.filter((t) => t !== 'SUB_PRODUCT').map((t) => ({ value: t, label: RELATION_LABELS[t] }));

/**
 * Linked products (PUT /products/:id/relations replaces the list, in display order).
 * Each change is saved at once and rolled back if the API refuses it. The storefront
 * only shows links the shopper may see.
 *
 * `kind="sub"` manages the sub-products: other versions of this product (sizes, colours,
 * packs) that customers choose on its page. They must be in the same category. Both lists
 * are one list in the API, so each saves the other's links along with its own.
 */
export function ProductLinks({ product, canEdit, onSaved, kind = 'links' }) {
  const sub = kind === 'sub';
  const mine = (r) => (r.type === 'SUB_PRODUCT') === sub;
  const { toast } = useToast();
  const [relations, setRelations] = useState(() => product.relations.filter(mine));
  const [saving, setSaving] = useState(false);
  const [adding, setAdding] = useState(false);

  // Follow the saved list when the product reloads.
  const [lastSaved, setLastSaved] = useState(product.relations);
  if (product.relations !== lastSaved) {
    setLastSaved(product.relations);
    setRelations(product.relations.filter(mine));
  }

  async function save(next) {
    const before = relations;
    setRelations(next);
    setSaving(true);
    try {
      const updated = await productsService.setRelations(
        product.id,
        [...product.relations.filter((r) => !mine(r)), ...next].map((r) => ({ productId: r.product.id, type: r.type })),
      );
      onSaved(updated);
    } catch (error) {
      setRelations(before);
      toast({ title: sub ? 'Sub-products not saved' : 'Links not saved', description: errorMessage(error), tone: 'danger' });
    } finally {
      setSaving(false);
    }
  }

  function move(index, delta) {
    const next = [...relations];
    [next[index], next[index + delta]] = [next[index + delta], next[index]];
    save(next);
  }

  return (
    <div className="flex flex-col gap-3">
      {relations.length === 0 ? (
        <p className="text-caption text-muted">{sub ? 'No sub-products yet.' : 'No linked products. Link accessories, alternatives and related products.'}</p>
      ) : (
        <ol className="flex flex-col gap-2">
          <AnimatePresence initial={false}>
            {relations.map((relation, index) => (
              <motion.li
                key={relation.product.id}
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: duration.base }}
                className="overflow-hidden"
              >
                <div className="flex flex-col gap-2 rounded-md border border-border p-3 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                    <Link href={`/products/edit?id=${relation.product.id}`} className="min-w-0 flex-1 basis-48 text-body font-semibold underline-offset-2 hover:underline">
                      <ProductCell name={relation.product.name} sku={relation.product.sku} src={relation.product.mainImageUrl} detail={priceOf(relation.product)} />
                    </Link>
                    {relation.product.status !== 'PUBLISHED' && <StatusBadge status={relation.product.status} />}
                  </div>
                  <div className="flex items-center gap-1">
                    {!sub && (
                      <SelectField
                        label="Link type"
                        hideLabel
                        className="w-40"
                        value={relation.type}
                        disabled={!canEdit || saving}
                        options={typeOptions}
                        onChange={(e) => save(relations.map((r, i) => (i === index ? { ...r, type: e.target.value } : r)))}
                      />
                    )}
                    {canEdit && (
                      <>
                        <button type="button" className={iconButton} disabled={saving || index === 0} onClick={() => move(index, -1)} aria-label="Move up">
                          <ArrowUp aria-hidden className="size-4" />
                        </button>
                        <button
                          type="button"
                          className={iconButton}
                          disabled={saving || index === relations.length - 1}
                          onClick={() => move(index, 1)}
                          aria-label="Move down"
                        >
                          <ArrowDown aria-hidden className="size-4" />
                        </button>
                        <button
                          type="button"
                          className={`${iconButton} hover:text-danger`}
                          disabled={saving}
                          onClick={() => save(relations.filter((_, i) => i !== index))}
                          aria-label={`${sub ? 'Remove' : 'Unlink'} ${relation.product.name}`}
                        >
                          <X aria-hidden className="size-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ol>
      )}

      {canEdit &&
        product.relations.length < MAX_RELATIONS &&
        (sub && !product.primaryCategory ? (
          <p className="text-caption text-muted">Choose and save a primary category first.</p>
        ) : adding ? (
          <AddLink
            product={product}
            sub={sub}
            linkedIds={product.relations.map((r) => r.product.id)}
            busy={saving}
            onCancel={() => setAdding(false)}
            onAdd={(found, type) => save([...relations, { type, product: found }])}
          />
        ) : (
          <Button variant="secondary" icon={Link2} className="self-start" onClick={() => setAdding(true)}>
            {sub ? 'Add a sub-product' : 'Link a product'}
          </Button>
        ))}
    </div>
  );
}

const priceOf = (p) => (p.priceIncVat ? `${formatMoney(p.salePriceIncVat ?? p.priceIncVat)} inc VAT` : null);

/** Sub-products list the category's products straight away; links need a search. */
function AddLink({ product, sub, linkedIds, busy, onCancel, onAdd }) {
  const [search, setSearch] = useState('');
  const [type, setType] = useState(sub ? 'SUB_PRODUCT' : 'ACCESSORY');
  const term = useDebouncedValue(search.trim(), 300);
  const categoryId = sub ? product.primaryCategory.id : undefined;
  const ready = sub || term.length >= 2;
  const results = useResource(
    () => (ready ? productsService.list({ q: term.length >= 2 ? term : undefined, categoryId, limit: sub ? 50 : 8 }) : Promise.resolve(null)),
    [term, categoryId],
  );
  // The category filter also finds products that are only listed there as an extra category.
  const found = (results.data?.items ?? []).filter((p) => p.id !== product.id && !linkedIds.includes(p.id) && (!sub || p.primaryCategory?.id === categoryId));

  return (
    <div className="flex flex-col gap-3 rounded-md border border-border bg-surface-2 p-3">
      <div className={cn('grid grid-cols-1 gap-3', !sub && 'sm:grid-cols-[minmax(0,1fr)_11rem]')}>
        <TextField
          label={sub ? `Find a product in ${product.primaryCategory.name}` : 'Find a product'}
          type="search"
          icon={Search}
          placeholder="Name, SKU or part number"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          autoFocus
        />
        {!sub && <SelectField label="Link as" value={type} onChange={(e) => setType(e.target.value)} options={typeOptions} />}
      </div>
      {ready && (
        <div aria-live="polite">
          {results.loading ? (
            <p className="flex items-center gap-2 text-caption text-muted">
              <Spinner className="size-4" /> Searching…
            </p>
          ) : results.error ? (
            <p className="text-body text-danger">{errorMessage(results.error)}</p>
          ) : found.length === 0 ? (
            <p className="text-caption text-muted">{sub ? 'No other products in this category match.' : 'No other products match.'}</p>
          ) : (
            <ul className="flex max-h-80 flex-col divide-y divide-border overflow-y-auto rounded-md border border-border bg-surface">
              {found.map((p) => (
                <li key={p.id} className="flex items-center gap-2 py-1 pr-1 pl-3">
                  <ProductCell name={p.name} sku={p.sku} src={p.mainImageUrl} detail={priceOf(p)} truncate className="flex-1 text-body" />
                  <Button size="sm" variant="secondary" icon={Plus} disabled={busy} onClick={() => onAdd(p, type)}>
                    Add
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <Button variant="ghost" size="sm" className="self-end" onClick={onCancel}>
        Done
      </Button>
    </div>
  );
}
