'use client';

import { ArrowDown, ArrowUp, Link2, Plus, Search, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { SelectField, TextField } from '@/components/ui/Field';
import { Spinner } from '@/components/ui/Spinner';
import { errorMessage } from '@/lib/api/errors';
import { MAX_RELATIONS, RELATION_LABELS, RELATION_TYPES } from '@/lib/catalogue';
import { useDebouncedValue } from '@/lib/hooks/useDebouncedValue';
import { useResource } from '@/lib/hooks/useResource';
import { duration } from '@/lib/motion';
import { productsService } from '@/lib/services/catalogue';

const iconButton =
  'grid size-11 shrink-0 place-items-center rounded-md text-muted transition-colors hover:bg-surface-2 hover:text-fg disabled:pointer-events-none disabled:opacity-40';

const typeOptions = RELATION_TYPES.map((t) => ({ value: t, label: RELATION_LABELS[t] }));

/**
 * Linked products (PUT /products/:id/relations replaces the list, in display order).
 * Each change is saved at once and rolled back if the API refuses it. The storefront
 * only shows links the shopper may see.
 */
export function ProductLinks({ product, canEdit, onSaved }) {
  const { toast } = useToast();
  const [relations, setRelations] = useState(product.relations);
  const [saving, setSaving] = useState(false);
  const [adding, setAdding] = useState(false);

  // Follow the saved list when the product reloads.
  const [lastSaved, setLastSaved] = useState(product.relations);
  if (product.relations !== lastSaved) {
    setLastSaved(product.relations);
    setRelations(product.relations);
  }

  async function save(next) {
    const before = relations;
    setRelations(next);
    setSaving(true);
    try {
      const updated = await productsService.setRelations(
        product.id,
        next.map((r) => ({ productId: r.product.id, type: r.type })),
      );
      onSaved(updated);
    } catch (error) {
      setRelations(before);
      toast({ title: 'Links not saved', description: errorMessage(error), tone: 'danger' });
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
        <p className="text-caption text-muted">No linked products. Link accessories, alternatives, related products and sub-products.</p>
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
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/products/edit?id=${relation.product.id}`}
                      className="block truncate text-body font-medium text-fg underline-offset-2 hover:underline"
                    >
                      {relation.product.name}
                    </Link>
                    <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-meta text-muted">
                      <span className="font-mono">{relation.product.sku}</span>
                      {relation.product.status !== 'PUBLISHED' && <StatusBadge status={relation.product.status} />}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <SelectField
                      label="Link type"
                      hideLabel
                      className="w-40"
                      value={relation.type}
                      disabled={!canEdit || saving}
                      options={typeOptions}
                      onChange={(e) => save(relations.map((r, i) => (i === index ? { ...r, type: e.target.value } : r)))}
                    />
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
                          aria-label={`Unlink ${relation.product.name}`}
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
        relations.length < MAX_RELATIONS &&
        (adding ? (
          <AddLink
            productId={product.id}
            linkedIds={relations.map((r) => r.product.id)}
            busy={saving}
            onCancel={() => setAdding(false)}
            onAdd={(found, type) => save([...relations, { type, product: found }])}
          />
        ) : (
          <Button variant="secondary" icon={Link2} className="self-start" onClick={() => setAdding(true)}>
            Link a product
          </Button>
        ))}
    </div>
  );
}

function AddLink({ productId, linkedIds, busy, onCancel, onAdd }) {
  const [search, setSearch] = useState('');
  const [type, setType] = useState('ACCESSORY');
  const term = useDebouncedValue(search.trim(), 300);
  const results = useResource(
    () => (term.length >= 2 ? productsService.list({ q: term, limit: 8 }) : Promise.resolve(null)),
    [term],
  );
  const found = (results.data?.items ?? []).filter((p) => p.id !== productId && !linkedIds.includes(p.id));

  return (
    <div className="flex flex-col gap-3 rounded-md border border-border bg-surface-2 p-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_11rem]">
        <TextField
          label="Find a product"
          type="search"
          icon={Search}
          placeholder="Name, SKU or part number"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          autoFocus
        />
        <SelectField label="Link as" value={type} onChange={(e) => setType(e.target.value)} options={typeOptions} />
      </div>
      {term.length >= 2 && (
        <div aria-live="polite">
          {results.loading ? (
            <p className="flex items-center gap-2 text-caption text-muted">
              <Spinner className="size-4" /> Searching…
            </p>
          ) : results.error ? (
            <p className="text-body text-danger">{errorMessage(results.error)}</p>
          ) : found.length === 0 ? (
            <p className="text-caption text-muted">No other products match.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border rounded-md border border-border bg-surface">
              {found.map((p) => (
                <li key={p.id} className="flex items-center gap-2 py-1 pr-1 pl-3">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body text-fg">{p.name}</span>
                    <span className="block truncate font-mono text-meta text-muted">{p.sku}</span>
                  </span>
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
