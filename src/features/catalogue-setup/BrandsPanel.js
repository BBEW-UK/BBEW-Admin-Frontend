'use client';

import { Factory, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { Dialog } from '@/components/ui/Dialog';
import { TextArea, TextField } from '@/components/ui/Field';
import { FileDrop } from '@/components/ui/FileDrop';
import { KpiGrid } from '@/components/ui/KpiCards';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/States';
import { Thumb } from '@/components/ui/Thumb';
import { errorMessage } from '@/lib/api/errors';
import { useAuth } from '@/lib/auth/AuthProvider';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { SLUG_PATTERN, slugify } from '@/lib/catalogue';
import { formatInteger, formatPercent } from '@/lib/format';
import { useDebouncedValue } from '@/lib/hooks/useDebouncedValue';
import { useResource } from '@/lib/hooks/useResource';
import { taxonomyService } from '@/lib/services/catalogue';

import { FormError, RowActions, Toolbar, optional, saveErrors } from './shared';

const KPI_CARDS = [
  { id: 'total', label: 'Total brands', value: (d) => d.length, caption: () => 'Manufacturers in the catalogue' },
  {
    id: 'active',
    label: 'Active brands',
    value: (d) => d.filter((b) => b.isActive).length,
    caption: (d) => `${formatPercent(d.filter((b) => b.isActive).length, d.length)} of brands`,
    captionTone: 'success',
  },
  { id: 'inactive', label: 'Inactive brands', value: (d) => d.filter((b) => !b.isActive).length, caption: () => 'Hidden from shoppers' },
  { id: 'logo', label: 'With a logo', value: (d) => d.filter((b) => b.logoUrl).length, caption: () => 'Shown on product pages' },
  {
    id: 'products',
    label: 'Branded products',
    value: (d) => d.reduce((sum, b) => sum + b.productCount, 0),
    caption: () => 'Products with a brand',
  },
  {
    id: 'unused',
    label: 'Unused brands',
    value: (d) => d.filter((b) => b.productCount === 0).length,
    caption: () => 'No products yet',
    captionTone: 'warning',
  },
];

/** Brands (GET /admin/catalogue/brands, by name). A brand used by products can't be deleted. */
export function BrandsPanel() {
  const { can } = useAuth();
  const { toast, undoable } = useToast();
  const canEdit = can(PERMISSIONS.CATALOGUE_EDIT);
  const canDelete = can(PERMISSIONS.CATALOGUE_DELETE);
  const [search, setSearch] = useState('');
  const term = useDebouncedValue(search.trim(), 300);
  const brands = useResource(() => taxonomyService.listBrands({ q: term || undefined }), [term]);
  const [editing, setEditing] = useState(null); // brand | {} for new

  // KPI row: the whole list. While searching, the list shown is filtered, so load it all.
  const stamp = (brands.data ?? []).map((b) => `${b.id}${b.isActive}${Boolean(b.logoUrl)}`).join();
  const unfiltered = useResource(() => (term ? taxonomyService.listBrands() : Promise.resolve(null)), [term, stamp]);
  const kpiData = term ? (unfiltered.data ?? undefined) : brands.data;

  function upsert(brand) {
    brands.setData((list) => {
      const rest = (list ?? []).filter((b) => b.id !== brand.id);
      return [...rest, brand].sort((a, b) => a.name.localeCompare(b.name));
    });
  }

  function remove(brand) {
    if (brand.productCount) {
      toast({ title: `${brand.name} is in use`, description: `${brand.productCount} products use it. Change their brand first.`, tone: 'info' });
      return;
    }
    const before = brands.data;
    brands.setData((list) => list.filter((b) => b.id !== brand.id));
    undoable({
      title: `Deleted ${brand.name}`,
      onUndo: () => brands.setData(before),
      onCommit: () => taxonomyService.deleteBrand(brand.id),
    });
  }

  return (
    <>
      {!brands.error && <KpiGrid label="Brand summary" columns={6} cards={KPI_CARDS} data={kpiData} />}
      <Toolbar search={search} onSearch={setSearch} placeholder="Search brands" addLabel="Add brand" onAdd={canEdit ? () => setEditing({}) : null} />
      {brands.error ? (
        <ErrorState error={brands.error} onRetry={brands.reload} />
      ) : !brands.data ? (
        <ListSkeleton rows={5} />
      ) : brands.data.length === 0 ? (
        <EmptyState icon={Factory} title={term ? 'No brands match' : 'No brands yet'} />
      ) : (
        <ul className="grid grid-cols-1 gap-2 lg:grid-cols-2">
          {brands.data.map((brand) => (
            <li key={brand.id} className="flex items-center gap-3 rounded-lg border border-border bg-surface py-2 pr-2 pl-3 shadow-card">
              <Thumb src={brand.logoUrl} alt="" icon={Factory} fit="contain" />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-1.5">
                  <span className="truncate text-body font-medium text-fg">{brand.name}</span>
                  {!brand.isActive && <Badge>Inactive</Badge>}
                </p>
                <p className="truncate text-meta text-muted">
                  <span className="font-mono">/{brand.slug}</span> · {formatInteger(brand.productCount)} {brand.productCount === 1 ? 'product' : 'products'}
                </p>
              </div>
              <RowActions
                name={brand.name}
                onEdit={canEdit ? () => setEditing(brand) : null}
                onDelete={canDelete ? () => remove(brand) : null}
              />
            </li>
          ))}
        </ul>
      )}

      <BrandDialog
        brand={editing}
        onClose={() => setEditing(null)}
        onSaved={(saved, created) => {
          upsert(saved);
          if (created) {
            // Stay open on the new brand so a logo can be added.
            setEditing(saved);
            toast({ title: `Added ${saved.name}`, description: 'You can add its logo now.', tone: 'success' });
          } else {
            setEditing(null);
            toast({ title: `Saved ${saved.name}`, tone: 'success' });
          }
        }}
        onLogo={upsert}
      />
    </>
  );
}

const blank = { name: '', slug: '', websiteUrl: '', description: '', isActive: true, seoTitle: '', seoDescription: '' };

function BrandDialog({ brand, onClose, onSaved, onLogo }) {
  const { toast } = useToast();
  const editing = Boolean(brand?.id);
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);
  const [current, setCurrent] = useState(null);

  const [lastId, setLastId] = useState(undefined);
  const id = brand ? (brand.id ?? 'new') : null;
  if (id !== lastId) {
    setLastId(id);
    setCurrent(brand?.id ? brand : null);
    if (brand) {
      setForm(
        brand.id
          ? {
              name: brand.name,
              slug: brand.slug,
              websiteUrl: brand.websiteUrl ?? '',
              description: brand.description ?? '',
              isActive: brand.isActive,
              seoTitle: brand.seoTitle ?? '',
              seoDescription: brand.seoDescription ?? '',
            }
          : blank,
      );
      setErrors({});
    }
  }

  const set = (field) => (e) => {
    setForm((f) => ({ ...f, [field]: e.target.value }));
    setErrors((x) => ({ ...x, [field]: null, form: null }));
  };

  async function submit(event) {
    event.preventDefault();
    const next = {};
    if (!form.name.trim()) next.name = 'Required.';
    if (form.slug.trim() && !SLUG_PATTERN.test(form.slug.trim())) next.slug = 'Lower-case letters, digits and single hyphens only.';
    if (form.websiteUrl.trim() && !/^https?:\/\/\S+$/i.test(form.websiteUrl.trim())) next.websiteUrl = 'Start with https:// or http://';
    setErrors(next);
    if (Object.keys(next).length) return;

    const body = {
      name: form.name.trim(),
      description: optional(form.description),
      websiteUrl: optional(form.websiteUrl),
      isActive: form.isActive,
      seoTitle: optional(form.seoTitle),
      seoDescription: optional(form.seoDescription),
    };
    if (optional(form.slug)) body.slug = form.slug.trim();
    else if (!editing) body.slug = null;

    setSaving(true);
    try {
      if (editing) onSaved(await taxonomyService.updateBrand(brand.id, body), false);
      else onSaved(await taxonomyService.createBrand(body), true);
    } catch (error) {
      setErrors(saveErrors(error));
    } finally {
      setSaving(false);
    }
  }

  async function logo(action) {
    setLogoBusy(true);
    try {
      const updated = await action();
      setCurrent(updated);
      onLogo(updated);
    } catch (error) {
      toast({ title: 'Logo not changed', description: errorMessage(error), tone: 'danger' });
    } finally {
      setLogoBusy(false);
    }
  }

  return (
    <Dialog
      open={Boolean(brand)}
      onClose={() => !saving && onClose()}
      size="lg"
      title={editing ? `Edit ${brand.name}` : 'Add brand'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            {editing ? 'Close' : 'Cancel'}
          </Button>
          <Button type="submit" form="brand-form" loading={saving}>
            {editing ? 'Save' : 'Add brand'}
          </Button>
        </>
      }
    >
      <form id="brand-form" onSubmit={submit} noValidate className="flex flex-col gap-4 pb-2">
        <FormError message={errors.form} />
        {editing && current && (
          <div className="flex items-center gap-3">
            <Thumb src={current.logoUrl} alt={`${current.name} logo`} icon={Factory} size="lg" fit="contain" />
            <div className="flex flex-1 flex-col gap-2">
              <FileDrop
                compact
                busy={logoBusy}
                accept="image/jpeg,image/png,image/webp"
                title={current.logoUrl ? 'Replace logo' : 'Add a logo'}
                hint="JPEG, PNG or WebP, up to 5 MB."
                onFiles={([file]) => logo(() => taxonomyService.uploadBrandLogo(current.id, file))}
              />
              {current.logoUrl && (
                <Button variant="ghost" size="sm" icon={Trash2} className="self-start" disabled={logoBusy} onClick={() => logo(() => taxonomyService.deleteBrandLogo(current.id))}>
                  Remove logo
                </Button>
              )}
            </div>
          </div>
        )}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField label="Name" value={form.name} onChange={set('name')} error={errors.name} maxLength={120} data-autofocus />
          <TextField
            label="URL slug"
            value={form.slug}
            onChange={set('slug')}
            error={errors.slug}
            maxLength={140}
            inputClassName="font-mono"
            placeholder={slugify(form.name) || 'made-from-the-name'}
          />
          <TextField label="Website" type="url" value={form.websiteUrl} onChange={set('websiteUrl')} error={errors.websiteUrl} maxLength={500} placeholder="https://" className="sm:col-span-2" />
        </div>
        <TextArea label="Description" value={form.description} onChange={set('description')} maxLength={2000} />
        <Checkbox
          label="Active"
          description="Inactive brands are left out of the storefront brand list."
          checked={form.isActive}
          onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField label="SEO title" value={form.seoTitle} onChange={set('seoTitle')} maxLength={200} />
          <TextField label="SEO description" value={form.seoDescription} onChange={set('seoDescription')} maxLength={500} />
        </div>
      </form>
    </Dialog>
  );
}
