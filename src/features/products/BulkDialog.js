'use client';

import { CircleAlert } from 'lucide-react';
import { useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { Button } from '@/components/ui/Button';
import { ChipPicker } from '@/components/ui/ChipPicker';
import { Dialog } from '@/components/ui/Dialog';
import { SelectField, TextField } from '@/components/ui/Field';
import { Switch } from '@/components/ui/Switch';
import { errorMessage } from '@/lib/api/errors';
import { MAX_ADDITIONAL_CATEGORIES, MAX_TAGS, VAT_LABELS, VAT_PERCENTS, VAT_RATES, VISIBILITIES, VISIBILITY_HINTS, VISIBILITY_LABELS, discountError } from '@/lib/catalogue';
import { productsService } from '@/lib/services/catalogue';

/** What each bulk action asks for and how it is sent (POST /products/bulk and /bulk/status). */
const ACTIONS = {
  PUBLISHED: { title: 'Publish products', button: 'Publish', note: 'Products missing a primary category or a required specification stay as they are and are listed afterwards.' },
  DRAFT: { title: 'Unpublish products', button: 'Unpublish', note: 'They go back to draft and leave the storefront.' },
  ARCHIVED: { title: 'Archive products', button: 'Archive', note: 'Archived products leave the storefront. Orders and links can still refer to them.' },
  SET_VISIBILITY: { title: 'Change visibility', button: 'Change visibility' },
  SET_SPONSORED: { title: 'Sponsor products', button: 'Save', note: 'Sponsored products are promoted on the storefront and marked “Sponsored”.' },
  SET_DISCOUNT: { title: 'Set a discount', button: 'Save discount', note: 'Taken off both the retail and the Trade price. Customers see the usual price struck through.' },
  SET_VAT: { title: 'VAT on or off', button: 'Save VAT' },
  SET_BRAND: { title: 'Change brand', button: 'Change brand' },
  ADD_TAGS: { title: 'Add tags', button: 'Add tags' },
  REMOVE_TAGS: { title: 'Remove tags', button: 'Remove tags' },
  ADD_CATEGORIES: { title: 'Add categories', button: 'Add categories', note: 'Added as extra categories; the primary category is unchanged.' },
  REMOVE_CATEGORIES: { title: 'Remove categories', button: 'Remove categories', note: "A product's primary category can't be removed here." },
};
const STATUS_KINDS = new Set(['PUBLISHED', 'DRAFT', 'ARCHIVED']);

const EMPTY = { visibility: 'PUBLIC', brandId: '', tagIds: [], categoryIds: [], sponsored: true, discount: true, percent: '', chargeVat: true, vatRate: 'STANDARD' };

export function BulkDialog({ action, productIds, products, lookups, onClose, onDone }) {
  const { toast } = useToast();
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState(null);

  // Start clean for each action.
  const [lastAction, setLastAction] = useState(action);
  if (action !== lastAction) {
    setLastAction(action);
    if (action) {
      setForm(EMPTY);
      setError(null);
      setResult(null);
    }
  }

  const config = action ? ACTIONS[action] : null;
  const count = productIds.length;
  const set = (patch) => {
    setForm((f) => ({ ...f, ...patch }));
    setError(null);
  };

  function body() {
    switch (action) {
      case 'SET_VISIBILITY':
        return { type: action, visibility: form.visibility, restrictedRangeId: null };
      case 'SET_SPONSORED':
        return { type: action, sponsored: form.sponsored };
      case 'SET_DISCOUNT':
        if (!form.discount) return { type: action, discountPercent: null };
        if (discountError(form.percent)) throw new Error(discountError(form.percent));
        return { type: action, discountPercent: Number(form.percent) };
      case 'SET_VAT':
        return { type: action, vatRate: form.chargeVat ? form.vatRate : 'EXEMPT' };
      case 'SET_BRAND':
        return { type: action, brandId: form.brandId || null };
      case 'ADD_TAGS':
      case 'REMOVE_TAGS':
        if (!form.tagIds.length) throw new Error('Choose at least one tag.');
        return { type: action, tagIds: form.tagIds };
      default:
        if (!form.categoryIds.length) throw new Error('Choose at least one category.');
        return { type: action, categoryIds: form.categoryIds };
    }
  }

  async function apply() {
    let request;
    try {
      request = STATUS_KINDS.has(action)
        ? productsService.bulkStatus({ productIds, status: action })
        : productsService.bulkEdit({ productIds, action: body() });
    } catch (validation) {
      setError(validation.message);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const outcome = await request;
      onDone(outcome);
      if (outcome.failed.length === 0) {
        toast({ title: `${outcome.updated.length} ${outcome.updated.length === 1 ? 'product' : 'products'} updated`, tone: 'success' });
        onClose();
      } else {
        setResult(outcome);
      }
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setSaving(false);
    }
  }

  const name = (id) => {
    const p = products.find((x) => x.id === id);
    return p ? `${p.sku} · ${p.name}` : 'A product';
  };

  return (
    <Dialog
      open={Boolean(action)}
      onClose={() => !saving && onClose()}
      title={config?.title ?? ''}
      description={result ? undefined : `${count} ${count === 1 ? 'product' : 'products'} selected.`}
      footer={
        result ? (
          <Button onClick={onClose}>Done</Button>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={apply} loading={saving}>
              {config?.button}
            </Button>
          </>
        )
      }
    >
      {result ? (
        <div className="flex flex-col gap-3 pb-2">
          <p className="text-body text-fg">
            {result.updated.length} updated. {result.failed.length} could not be changed and are still selected:
          </p>
          <ul className="flex flex-col gap-2">
            {result.failed.map((f) => (
              <li key={f.productId} className="flex gap-2 rounded-md border border-border bg-surface-2 p-3 text-body">
                <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-danger" />
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-fg">{name(f.productId)}</span>
                  <span className="block text-muted">{f.message}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="flex flex-col gap-4 pb-2">
          {error && (
            <p role="alert" className="rounded-md border border-danger/40 bg-danger-soft px-3 py-2.5 text-body text-fg">
              {error}
            </p>
          )}
          {config?.note && <p className="text-caption text-muted">{config.note}</p>}

          {action === 'SET_VISIBILITY' && (
            <SelectField
              label="Visibility"
              value={form.visibility}
              onChange={(e) => set({ visibility: e.target.value })}
              options={VISIBILITIES.filter((v) => v !== 'RESTRICTED').map((v) => ({ value: v, label: VISIBILITY_LABELS[v] }))}
              hint={VISIBILITY_HINTS[form.visibility]}
            />
          )}

          {action === 'SET_SPONSORED' && <Switch label="Sponsored" checked={form.sponsored} onChange={(sponsored) => set({ sponsored })} />}

          {action === 'SET_DISCOUNT' && (
            <>
              <Switch label="Discount these products" description="Switch off to remove their discount." checked={form.discount} onChange={(discount) => set({ discount })} />
              {form.discount && (
                <TextField label="Discount (%)" inputMode="decimal" value={form.percent} onChange={(e) => set({ percent: e.target.value })} placeholder="e.g. 10" />
              )}
            </>
          )}

          {action === 'SET_VAT' && (
            <>
              <Switch label="Charge VAT" description="Switch off for products sold without VAT (exempt)." checked={form.chargeVat} onChange={(chargeVat) => set({ chargeVat })} />
              {form.chargeVat && (
                <SelectField label="VAT rate" value={form.vatRate} onChange={(e) => set({ vatRate: e.target.value })} options={VAT_RATES.filter((v) => v !== 'EXEMPT').map((v) => ({ value: v, label: `${VAT_LABELS[v]} (${VAT_PERCENTS[v]})` }))} />
              )}
            </>
          )}

          {action === 'SET_BRAND' && (
            <SelectField
              label="Brand"
              value={form.brandId}
              onChange={(e) => set({ brandId: e.target.value })}
              options={[{ value: '', label: 'No brand' }, ...(lookups.brands.data ?? []).map((b) => ({ value: b.id, label: b.name }))]}
            />
          )}

          {(action === 'ADD_TAGS' || action === 'REMOVE_TAGS') && (
            <ChipPicker
              label="Tags"
              max={MAX_TAGS}
              value={form.tagIds}
              onChange={(tagIds) => set({ tagIds })}
              options={(lookups.tags.data ?? []).map((t) => ({ value: t.id, label: t.name, colour: t.colour }))}
              placeholder="Choose a tag…"
            />
          )}

          {(action === 'ADD_CATEGORIES' || action === 'REMOVE_CATEGORIES') && (
            <ChipPicker
              label="Categories"
              max={MAX_ADDITIONAL_CATEGORIES}
              value={form.categoryIds}
              onChange={(categoryIds) => set({ categoryIds })}
              options={lookups.flatCategories.map((c) => ({ value: c.id, label: c.path }))}
              placeholder="Choose a category…"
            />
          )}
        </div>
      )}
    </Dialog>
  );
}
