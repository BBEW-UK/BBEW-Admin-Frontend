'use client';

import { Archive, ArrowLeft, CircleAlert, CircleCheck, Eye, RefreshCw, Save, Send, Trash2, Undo2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ChipPicker } from '@/components/ui/ChipPicker';
import { Dialog } from '@/components/ui/Dialog';
import { SelectField, TextArea, TextField } from '@/components/ui/Field';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/States';
import { Switch } from '@/components/ui/Switch';
import { ApiError, errorMessage, fieldErrors } from '@/lib/api/errors';
import { useAuth } from '@/lib/auth/AuthProvider';
import { PERMISSIONS } from '@/lib/auth/permissions';
import {
  MAX_ADDITIONAL_CATEGORIES,
  MAX_TAGS,
  SELLING_UNITS,
  SKU_PATTERN,
  SLUG_PATTERN,
  VAT_LABELS,
  VAT_PERCENTS,
  VAT_RATES,
  VISIBILITIES,
  VISIBILITY_HINTS,
  VISIBILITY_LABELS,
  categoryOptions,
  discountError,
} from '@/lib/catalogue';
import { cn } from '@/lib/cn';
import { formatDateTime, humanize } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { useTaxonomy } from '@/lib/hooks/useTaxonomy';
import { duration, ease } from '@/lib/motion';
import { MERCHANDISING_FEATURES, productsService } from '@/lib/services/catalogue';

import { ProductLinks } from './ProductLinks';
import { ProductDocuments, ProductImages } from './ProductMedia';
import { SpecificationFields, specFromText, specToText, useApplicableSpecs } from './SpecificationFields';

const NO_SPECS = [];

const EMPTY_FORM = {
  sku: '',
  name: '',
  slug: '',
  manufacturerPartNumber: '',
  brandId: '',
  primaryCategoryId: '',
  additionalCategoryIds: [],
  shortDescription: '',
  description: '',
  sellingUnit: 'EACH',
  minOrderQuantity: '1',
  orderIncrement: '1',
  maxOrderQuantity: '',
  vatRate: 'STANDARD',
  sponsored: false,
  discountPercent: '',
  visibility: 'PUBLIC',
  restrictedRangeId: '',
  tagIds: [],
  keywords: '',
  seoTitle: '',
  seoDescription: '',
  specs: {},
};

function fromProduct(p) {
  return {
    sku: p.sku,
    name: p.name,
    slug: p.slug,
    manufacturerPartNumber: p.manufacturerPartNumber ?? '',
    brandId: p.brand?.id ?? '',
    primaryCategoryId: p.primaryCategory?.id ?? '',
    additionalCategoryIds: p.additionalCategories.map((c) => c.id),
    shortDescription: p.shortDescription ?? '',
    description: p.description ?? '',
    sellingUnit: p.sellingUnit,
    minOrderQuantity: String(p.minOrderQuantity),
    orderIncrement: String(p.orderIncrement),
    maxOrderQuantity: p.maxOrderQuantity === null ? '' : String(p.maxOrderQuantity),
    vatRate: p.vatRate,
    sponsored: Boolean(p.sponsored),
    discountPercent: p.discountPercent ? String(p.discountPercent) : '',
    visibility: p.visibility,
    restrictedRangeId: p.restrictedRange?.id ?? '',
    tagIds: p.tags.map((t) => t.id),
    keywords: p.keywords ?? '',
    seoTitle: p.seoTitle ?? '',
    seoDescription: p.seoDescription ?? '',
    specs: Object.fromEntries(p.specifications.map((s) => [s.attributeId, specToText(s.value)])),
  };
}

const SECTIONS = [
  { id: 'details', label: 'Product details' },
  { id: 'categories', label: 'Categories' },
  { id: 'descriptions', label: 'Descriptions' },
  { id: 'specifications', label: 'Specifications' },
  { id: 'selling', label: 'Selling, VAT & offers' },
  { id: 'visibility', label: 'Visibility' },
  { id: 'search', label: 'Tags & search' },
  { id: 'images', label: 'Images', saved: true },
  { id: 'documents', label: 'Documents', saved: true },
  { id: 'sub-products', label: 'Sub-products', saved: true },
  { id: 'links', label: 'Linked products', saved: true },
];

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const optional = (text) => (text.trim() ? text.trim() : null);
const whole = (text) => (/^\d+$/.test(text.trim()) ? Number(text.trim()) : NaN);

/** Sponsoring and the product's own discount, which only the mock stores (MERCHANDISING_FEATURES). */
const merchandising = (form) => ({
  ...(MERCHANDISING_FEATURES.sponsored && { sponsored: form.sponsored }),
  ...(MERCHANDISING_FEATURES.discount && { discountPercent: form.discountPercent.trim() ? Number(form.discountPercent) : null }),
});

/**
 * Checks the form and turns it into an API body. `baseline` (the saved product's form)
 * limits the body to changed fields on update. Returns { body, errors }.
 */
function toBody(form, baseline, specs, creating) {
  const errors = {};
  if (!form.name.trim()) errors.name = 'Give the product a name.';
  if (creating && !SKU_PATTERN.test(form.sku.trim())) {
    errors.sku = 'Letters, digits and . _ / + - only, starting with a letter or digit (64 at most).';
  }
  if (form.slug.trim() && !SLUG_PATTERN.test(form.slug.trim())) errors.slug = 'Lower-case letters, digits and single hyphens only.';
  const min = whole(form.minOrderQuantity);
  const step = whole(form.orderIncrement);
  const max = form.maxOrderQuantity.trim() ? whole(form.maxOrderQuantity) : null;
  if (!(step >= 1)) errors.orderIncrement = 'A whole number, at least 1.';
  if (!(min >= 1)) errors.minOrderQuantity = 'A whole number, at least 1.';
  else if (step >= 1 && min % step !== 0) errors.minOrderQuantity = `Must be a multiple of the increment (${step}).`;
  if (max !== null) {
    if (!(max >= 1)) errors.maxOrderQuantity = 'A whole number, or leave it empty.';
    else if (min >= 1 && max < min) errors.maxOrderQuantity = 'Must be at least the minimum.';
    else if (step >= 1 && max % step !== 0) errors.maxOrderQuantity = `Must be a multiple of the increment (${step}).`;
  }
  if (form.discountPercent.trim() && discountError(form.discountPercent)) errors.discountPercent = discountError(form.discountPercent);
  if (form.visibility === 'RESTRICTED' && !form.restrictedRangeId) errors.restrictedRangeId = 'Choose the range of accounts.';

  const attributes = [];
  for (const spec of specs ?? []) {
    const text = form.specs[spec.attributeId] ?? '';
    if (text === (baseline.specs[spec.attributeId] ?? '')) continue;
    try {
      attributes.push({ attributeId: spec.attributeId, value: specFromText(spec.dataType, text) });
    } catch (error) {
      errors[`spec:${spec.attributeId}`] = error.message;
    }
  }

  const full = {
    name: form.name.trim(),
    slug: optional(form.slug),
    manufacturerPartNumber: optional(form.manufacturerPartNumber),
    brandId: form.brandId || null,
    primaryCategoryId: form.primaryCategoryId || null,
    additionalCategoryIds: form.additionalCategoryIds.filter((id) => id !== form.primaryCategoryId),
    shortDescription: optional(form.shortDescription),
    description: optional(form.description),
    sellingUnit: form.sellingUnit,
    minOrderQuantity: min,
    orderIncrement: step,
    maxOrderQuantity: max,
    vatRate: form.vatRate,
    ...merchandising(form),
    visibility: form.visibility,
    restrictedRangeId: form.visibility === 'RESTRICTED' ? form.restrictedRangeId : null,
    tagIds: form.tagIds,
    keywords: optional(form.keywords),
    seoTitle: optional(form.seoTitle),
    seoDescription: optional(form.seoDescription),
  };

  if (creating) {
    return { errors, body: { sku: form.sku.trim(), ...full, attributes: attributes.filter((a) => a.value !== null) } };
  }

  const body = {};
  const was = {
    name: baseline.name.trim(),
    slug: optional(baseline.slug),
    manufacturerPartNumber: optional(baseline.manufacturerPartNumber),
    brandId: baseline.brandId || null,
    primaryCategoryId: baseline.primaryCategoryId || null,
    additionalCategoryIds: baseline.additionalCategoryIds,
    shortDescription: optional(baseline.shortDescription),
    description: optional(baseline.description),
    sellingUnit: baseline.sellingUnit,
    minOrderQuantity: whole(baseline.minOrderQuantity),
    orderIncrement: whole(baseline.orderIncrement),
    maxOrderQuantity: baseline.maxOrderQuantity ? whole(baseline.maxOrderQuantity) : null,
    vatRate: baseline.vatRate,
    ...merchandising(baseline),
    visibility: baseline.visibility,
    restrictedRangeId: baseline.visibility === 'RESTRICTED' ? baseline.restrictedRangeId : null,
    tagIds: baseline.tagIds,
    keywords: optional(baseline.keywords),
    seoTitle: optional(baseline.seoTitle),
    seoDescription: optional(baseline.seoDescription),
  };
  for (const [k, value] of Object.entries(full)) {
    if (!same(value, was[k])) body[k] = value;
  }
  // The API checks visibility and range together, and the quantities together.
  if ('visibility' in body || 'restrictedRangeId' in body) {
    body.visibility = full.visibility;
    body.restrictedRangeId = full.restrictedRangeId;
  }
  if (['minOrderQuantity', 'orderIncrement', 'maxOrderQuantity'].some((k) => k in body)) {
    body.minOrderQuantity = full.minOrderQuantity;
    body.orderIncrement = full.orderIncrement;
    body.maxOrderQuantity = full.maxOrderQuantity;
  }
  if (attributes.length) body.attributes = attributes;
  return { errors, body };
}

/** API business errors → the field they're about. */
function errorsFromApi(error, specs) {
  const fields = fieldErrors(error);
  if (!(error instanceof ApiError)) return { form: errorMessage(error), ...fields };
  const message = errorMessage(error);
  switch (error.code) {
    case 'SKU_TAKEN':
    case 'INVALID_SKU':
      return { sku: message };
    case 'SLUG_TAKEN':
    case 'SLUG_REQUIRED':
      return { slug: message };
    case 'INVALID_DISCOUNT':
      return { discountPercent: error.message };
    case 'SUB_PRODUCT_CATEGORY':
      return { primaryCategoryId: error.message };
    case 'INVALID_QUANTITY_RULES':
      return { minOrderQuantity: error.message };
    case 'RESTRICTED_RANGE_REQUIRED':
      return { restrictedRangeId: message };
    case 'INVALID_ATTRIBUTE_VALUE':
    case 'ATTRIBUTE_NOT_APPLICABLE': {
      const code = error.details[0]?.attribute;
      const spec = specs?.find((s) => s.code === code);
      return spec ? { [`spec:${spec.attributeId}`]: error.message } : { form: error.message };
    }
    default:
      return { form: message, ...fields };
  }
}

/** /products/edit?id=… — reads the id from the URL (inside Suspense, see the page). */
export function EditProductPage() {
  const id = useSearchParams().get('id');
  if (!id) {
    return (
      <EmptyState
        title="No product chosen"
        description="Open a product from the list."
        action={
          <Button variant="secondary" icon={ArrowLeft} href="/products">
            Products
          </Button>
        }
      />
    );
  }
  return <ProductEditor key={id} productId={id} />;
}

/**
 * Full-page product editor (Stitch design 70): numbered sections with a sticky side
 * panel on desktop for status, what blocks publishing and the actions. Without
 * `productId` it creates a draft, then moves to its edit page, where images, documents
 * and links can be added (they need the product to exist).
 *
 * Saves send only changed fields with `expectedVersion`, so someone else's change is
 * never overwritten (409 PRODUCT_VERSION_CONFLICT shows a reload prompt instead).
 */
export function ProductEditor({ productId }) {
  const router = useRouter();
  const { can } = useAuth();
  const { toast } = useToast();
  const creating = !productId;
  const canEdit = can(PERMISSIONS.CATALOGUE_EDIT);
  const canPublish = can(PERMISSIONS.CATALOGUE_PUBLISH);
  const canDelete = can(PERMISSIONS.CATALOGUE_DELETE);
  const readOnly = !canEdit;

  const lookups = useTaxonomy({ categories: true, brands: true, tags: true, attributes: true });
  const loaded = useResource(() => (productId ? productsService.get(productId) : Promise.resolve(null)), [productId ?? '']);

  const [product, setProduct] = useState(null);
  const [baseline, setBaseline] = useState(EMPTY_FORM);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [statusBusy, setStatusBusy] = useState(null);
  const [conflict, setConflict] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const dirty = !same(form, baseline);

  // Take a (re)loaded product unless the form has unsaved edits: replacing it then could
  // silently drop someone else's change, so a stale copy waits for the conflict check.
  const [seen, setSeen] = useState(null);
  if (loaded.data && loaded.data !== seen) {
    setSeen(loaded.data);
    if (!product || !dirty) {
      const next = fromProduct(loaded.data);
      setProduct(loaded.data);
      setBaseline(next);
      setForm(next);
    }
  }

  const categoryIds = [form.primaryCategoryId, ...form.additionalCategoryIds];
  const specState = useApplicableSpecs(categoryIds, product?.specifications ?? NO_SPECS);

  // Warn before leaving the page with unsaved edits.
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const set = (field) => (e) => update({ [field]: e.target.value });
  function update(patch) {
    setForm((f) => ({ ...f, ...patch }));
    setErrors((x) => {
      const next = { ...x, form: null };
      for (const key of Object.keys(patch)) delete next[key];
      return next;
    });
  }
  function setSpec(attributeId, value) {
    setForm((f) => ({ ...f, specs: { ...f.specs, [attributeId]: value } }));
    setErrors((x) => ({ ...x, [`spec:${attributeId}`]: null, form: null }));
  }

  function accept(saved) {
    const next = fromProduct(saved);
    setProduct(saved);
    setBaseline(next);
    setForm(next);
    setErrors({});
    setConflict(false);
  }

  async function save(event) {
    event?.preventDefault();
    const { body, errors: problems } = toBody(form, baseline, specState.specs, creating);
    if (Object.keys(problems).length) {
      setErrors(problems);
      toast({ title: 'Check the highlighted fields', tone: 'danger' });
      return;
    }
    setSaving(true);
    try {
      if (creating) {
        const created = await productsService.create(body);
        // This page stays alive in the background (Activity): start the next one empty.
        setForm(EMPTY_FORM);
        setErrors({});
        toast({ title: 'Draft created', description: 'Add images, documents and links, then publish it.', tone: 'success' });
        router.replace(`/products/edit?id=${created.id}`);
        return;
      }
      if (Object.keys(body).length === 0) return;
      accept(await productsService.update(product.id, { ...body, expectedVersion: product.version }));
      toast({ title: 'Changes saved', tone: 'success' });
    } catch (error) {
      if (error instanceof ApiError && error.code === 'PRODUCT_VERSION_CONFLICT') setConflict(true);
      else if (error instanceof ApiError && error.code === 'PRODUCT_NOT_PUBLISHABLE') {
        setErrors({ form: 'A published product must stay publishable. Fill in what is listed under “Ready to publish”, or unpublish it first.' });
        setProduct((p) => ({ ...p, publishProblems: error.details }));
      } else setErrors(errorsFromApi(error, specState.specs));
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(status) {
    setStatusBusy(status);
    try {
      accept(await productsService.changeStatus(product.id, { status, expectedVersion: product.version }));
      toast({ title: { PUBLISHED: 'Published', DRAFT: 'Moved back to draft', ARCHIVED: 'Archived' }[status], tone: 'success' });
    } catch (error) {
      if (error instanceof ApiError && error.code === 'PRODUCT_VERSION_CONFLICT') setConflict(true);
      else if (error instanceof ApiError && error.code === 'PRODUCT_NOT_PUBLISHABLE') {
        setProduct((p) => ({ ...p, publishProblems: error.details }));
        toast({ title: 'Not published', description: 'Fix what is listed under “Ready to publish”.', tone: 'danger' });
      } else toast({ title: 'Status not changed', description: errorMessage(error), tone: 'danger' });
    } finally {
      setStatusBusy(null);
    }
  }

  async function reloadLatest() {
    const latest = await productsService.get(product.id).catch((error) => {
      toast({ title: 'Could not reload', description: errorMessage(error), tone: 'danger' });
      return null;
    });
    if (latest) {
      accept(latest);
      toast({ title: 'Reloaded the latest version', description: 'Make your changes again, then save.', tone: 'info' });
    }
  }

  /** Media and link changes: merge, and count the server's version bump. */
  function onMediaChange(patch, bump) {
    setProduct((p) => ({ ...p, ...(typeof patch === 'function' ? patch(p) : patch), version: p.version + bump }));
  }

  function onLinksSaved(saved) {
    setProduct((p) => ({ ...p, relations: saved.relations, version: saved.version, publishProblems: saved.publishProblems }));
  }

  async function remove() {
    try {
      await productsService.remove(product.id);
      setConfirmDelete(false);
      toast({ title: `Deleted ${product.sku}`, tone: 'success' });
      router.push('/products');
    } catch (error) {
      setConfirmDelete(false);
      toast({ title: 'Not deleted', description: errorMessage(error), tone: 'danger' });
    }
  }

  // ---- render
  if (!creating && loaded.error && !product) {
    return (
      <>
        <BackLink />
        <ErrorState error={loaded.error} onRetry={loaded.reload} />
      </>
    );
  }
  if (!creating && !product) return <EditorSkeleton />;

  const flat = lookups.flatCategories;
  const brandOptions = (lookups.brands.data ?? []).map((b) => ({ value: b.id, label: b.isActive ? b.name : `${b.name} (inactive)` }));
  const sections = SECTIONS.filter((s) => !s.saved || !creating);
  const deletable = product && product.status === 'DRAFT' && !product.publishedAt;

  return (
    <>
      <BackLink productId={productId} />
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3 lg:mb-7">
        <div className="min-w-0 flex-1 basis-64">
          <h1 className="font-display text-title tracking-[-0.3px] text-fg lg:tracking-[-0.5px]">
            {creating ? 'Add product' : product.name}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-caption text-muted">
            {creating ? (
              'New products start as drafts. Publish when the details are complete.'
            ) : (
              <>
                <span className="font-mono">{product.sku}</span>
                <StatusBadge status={product.status} />
                {product.visibility !== 'PUBLIC' && <StatusBadge status={product.visibility} label={VISIBILITY_LABELS[product.visibility]} />}
                <span>Updated {formatDateTime(product.updatedAt)}</span>
              </>
            )}
          </p>
        </div>
      </div>

      <AnimatePresence>
        {conflict && (
          <motion.div
            role="alert"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: duration.base, ease: ease.out }}
            className="overflow-hidden"
          >
            <div className="mb-4 flex flex-col gap-3 rounded-lg border border-warning/40 bg-warning-soft p-4 sm:flex-row sm:items-center">
              <CircleAlert aria-hidden className="size-5 shrink-0 text-warning" />
              <p className="flex-1 text-body text-fg">
                Someone else changed this product after you opened it. Reload to see the latest version; your unsaved edits will be lost.
              </p>
              <Button variant="secondary" size="sm" icon={RefreshCw} onClick={reloadLatest}>
                Reload
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <nav aria-label="Sections" className="scrollbar-none -mx-4 mb-4 flex gap-1.5 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:hidden">
        {sections.map((s, i) => (
          <a key={s.id} href={`#${s.id}`} className="flex h-9 shrink-0 items-center rounded-full border border-border bg-surface px-3 text-caption text-muted hover:text-fg">
            {i + 1}. {s.label}
          </a>
        ))}
      </nav>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start">
        <form id="product-form" onSubmit={save} noValidate className="flex min-w-0 flex-col gap-4">
          {errors.form && (
            <p role="alert" className="rounded-md border border-danger/40 bg-danger-soft px-3 py-2.5 text-body text-fg">
              {errors.form}
            </p>
          )}

          <Section n={1} id="details" title="Product details">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <TextField label="Name *" className="sm:col-span-2" value={form.name} onChange={set('name')} error={errors.name} maxLength={250} disabled={readOnly} />
              <TextField
                label={creating ? 'SKU *' : 'SKU'}
                value={form.sku}
                onChange={set('sku')}
                error={errors.sku}
                maxLength={64}
                disabled={!creating}
                inputClassName="font-mono"
                autoComplete="off"
                hint={creating ? 'Unique, ignoring case. It cannot change later.' : 'SKUs cannot change.'}
              />
              <TextField
                label="Manufacturer part number"
                value={form.manufacturerPartNumber}
                onChange={set('manufacturerPartNumber')}
                maxLength={100}
                disabled={readOnly}
                autoComplete="off"
              />
              <SelectField
                label="Brand"
                value={form.brandId}
                onChange={set('brandId')}
                disabled={readOnly}
                options={[{ value: '', label: lookups.brands.data ? 'No brand' : 'Loading brands…' }, ...brandOptions]}
              />
              <TextField
                label="URL slug"
                value={form.slug}
                onChange={set('slug')}
                error={errors.slug}
                maxLength={280}
                disabled={readOnly}
                autoComplete="off"
                inputClassName="font-mono"
                placeholder={creating ? 'Made from the name and SKU' : undefined}
                hint="The product's address on the storefront."
              />
            </div>
          </Section>

          <Section n={2} id="categories" title="Categories" description="The primary category is required to publish. Categories decide the specifications.">
            <div className="flex flex-col gap-4">
              <SelectField
                label="Primary category"
                error={errors.primaryCategoryId}
                value={form.primaryCategoryId}
                onChange={(e) =>
                  update({
                    primaryCategoryId: e.target.value,
                    additionalCategoryIds: form.additionalCategoryIds.filter((id) => id !== e.target.value),
                  })
                }
                disabled={readOnly}
                options={[{ value: '', label: lookups.categories.data ? 'None yet' : 'Loading categories…' }, ...categoryOptions(flat)]}
              />
              <ChipPicker
                label="Also list in"
                max={MAX_ADDITIONAL_CATEGORIES}
                value={form.additionalCategoryIds}
                onChange={(additionalCategoryIds) => update({ additionalCategoryIds })}
                disabled={readOnly}
                options={flat.filter((c) => c.id !== form.primaryCategoryId).map((c) => ({ value: c.id, label: c.path }))}
                placeholder="Add a category…"
                emptyText="No other categories."
                hint={`Up to ${MAX_ADDITIONAL_CATEGORIES}.`}
              />
            </div>
          </Section>

          <Section n={3} id="descriptions" title="Descriptions">
            <div className="flex flex-col gap-4">
              <TextArea label="Short description" value={form.shortDescription} onChange={set('shortDescription')} maxLength={500} disabled={readOnly} hint="Shown on product cards. 500 characters at most." />
              <TextArea label="Description" rows={8} value={form.description} onChange={set('description')} maxLength={20000} disabled={readOnly} hint="Plain text or Markdown. Line breaks are kept." />
            </div>
          </Section>

          <Section
            n={4}
            id="specifications"
            title="Specifications"
            description="Required ones (*) need a value before the product can be published. Filterable ones become storefront filters."
          >
            <SpecificationFields
              specs={specState.specs}
              error={specState.error}
              onRetry={specState.reload}
              attributes={lookups.attributes.data}
              values={form.specs}
              errors={errors}
              onChange={setSpec}
              disabled={readOnly}
              hasCategories={categoryIds.some(Boolean)}
            />
          </Section>

          <Section n={5} id="selling" title="Selling, VAT & offers" description="Quantities are whole selling units. The minimum and maximum must be multiples of the increment (sold in boxes of 10: increment 10).">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <SelectField label="Selling unit" value={form.sellingUnit} onChange={set('sellingUnit')} disabled={readOnly} options={SELLING_UNITS.map((u) => ({ value: u, label: humanize(u) }))} />
              <TextField label="Minimum order" inputMode="numeric" value={form.minOrderQuantity} onChange={set('minOrderQuantity')} error={errors.minOrderQuantity} disabled={readOnly} />
              <TextField label="Order increment" inputMode="numeric" value={form.orderIncrement} onChange={set('orderIncrement')} error={errors.orderIncrement} disabled={readOnly} />
              <TextField label="Maximum order" inputMode="numeric" value={form.maxOrderQuantity} onChange={set('maxOrderQuantity')} error={errors.maxOrderQuantity} disabled={readOnly} placeholder="No maximum" />
            </div>
            <div className="mt-5 grid grid-cols-1 gap-x-6 gap-y-3 border-t border-border pt-4 sm:grid-cols-2">
              <div>
                <Switch
                  label="Charge VAT"
                  description="Off for products sold without VAT (exempt)."
                  checked={form.vatRate !== 'EXEMPT'}
                  onChange={(on) => update({ vatRate: on ? (baseline.vatRate === 'EXEMPT' ? 'STANDARD' : baseline.vatRate) : 'EXEMPT' })}
                  disabled={readOnly}
                />
                {form.vatRate !== 'EXEMPT' && (
                  <SelectField
                    label="VAT rate"
                    className="mt-2"
                    value={form.vatRate}
                    onChange={set('vatRate')}
                    disabled={readOnly}
                    options={VAT_RATES.filter((v) => v !== 'EXEMPT').map((v) => ({ value: v, label: `${VAT_LABELS[v]} (${VAT_PERCENTS[v]})` }))}
                  />
                )}
              </div>
              {MERCHANDISING_FEATURES.discount && (
                <TextField
                  label="Discount (%)"
                  inputMode="decimal"
                  value={form.discountPercent}
                  onChange={set('discountPercent')}
                  error={errors.discountPercent}
                  disabled={readOnly}
                  placeholder="No discount"
                  hint="Off both the retail and the Trade price. Customers see the usual price struck through."
                />
              )}
              {MERCHANDISING_FEATURES.sponsored && (
                <Switch
                  label="Sponsored"
                  description="Promoted on the storefront and marked “Sponsored”."
                  checked={form.sponsored}
                  onChange={(sponsored) => update({ sponsored })}
                  disabled={readOnly}
                />
              )}
            </div>
          </Section>

          <Section n={6} id="visibility" title="Visibility" description="Who sees the product on the storefront, and who can buy it.">
            <fieldset className="flex flex-col gap-3" disabled={readOnly}>
              <legend className="sr-only">Visibility</legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {/* Restricted ranges are no longer set up here; a product that already has one keeps it until changed. */}
                {VISIBILITIES.filter((v) => v !== 'RESTRICTED' || baseline.visibility === 'RESTRICTED').map((v) => (
                  <label
                    key={v}
                    className={cn(
                      'flex min-h-11 cursor-pointer items-start gap-3 rounded-md border p-3 transition-colors',
                      form.visibility === v ? 'border-primary bg-primary-soft' : 'border-border hover:bg-surface-2',
                    )}
                  >
                    <input
                      type="radio"
                      name="visibility"
                      value={v}
                      checked={form.visibility === v}
                      onChange={() => update({ visibility: v, restrictedRangeId: v === 'RESTRICTED' ? baseline.restrictedRangeId : '' })}
                      className="mt-0.5 size-4 shrink-0 accent-link"
                    />
                    <span>
                      <span className="block text-body font-semibold text-fg">{VISIBILITY_LABELS[v]}</span>
                      <span className="block text-meta text-muted">{VISIBILITY_HINTS[v]}</span>
                    </span>
                  </label>
                ))}
              </div>
              {form.visibility === 'RESTRICTED' && product?.restrictedRange && (
                <p className="text-caption text-muted">
                  Range: <span className="font-semibold text-fg">{product.restrictedRange.name}</span>
                </p>
              )}
            </fieldset>
          </Section>

          <Section n={7} id="search" title="Tags & search">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <ChipPicker
                label="Tags"
                className="sm:col-span-2"
                max={MAX_TAGS}
                value={form.tagIds}
                onChange={(tagIds) => update({ tagIds })}
                disabled={readOnly}
                options={(lookups.tags.data ?? []).map((t) => ({ value: t.id, label: t.name, colour: t.colour }))}
                placeholder="Add a tag…"
                emptyText="No tags."
              />
              <TextField
                label="Search keywords"
                className="sm:col-span-2"
                value={form.keywords}
                onChange={set('keywords')}
                maxLength={500}
                disabled={readOnly}
                hint="Extra words people search for, e.g. “T&E twin earth”."
              />
              <TextField label="SEO title" value={form.seoTitle} onChange={set('seoTitle')} maxLength={200} disabled={readOnly} />
              <TextField label="SEO description" value={form.seoDescription} onChange={set('seoDescription')} maxLength={500} disabled={readOnly} />
            </div>
          </Section>

          {!creating && (
            <>
              <Section n={8} id="images" title="Images" description="Saved as you go. The first image is the main image.">
                <ProductImages product={product} canEdit={canEdit} onChange={onMediaChange} />
              </Section>
              <Section n={9} id="documents" title="Documents" description="Saved as you go.">
                <ProductDocuments product={product} canEdit={canEdit} onChange={onMediaChange} />
              </Section>
              <Section n={10} id="sub-products" title="Sub-products" description="Other sizes, colours or packs of this product. Customers choose between them on this product’s page, each with its own price. Only products from the same category.">
                <ProductLinks kind="sub" product={product} canEdit={canEdit} onSaved={onLinksSaved} />
              </Section>
              <Section n={11} id="links" title="Linked products" description="Accessories, alternatives and related products. Saved as you go, in the order shown.">
                <ProductLinks product={product} canEdit={canEdit} onSaved={onLinksSaved} />
              </Section>
            </>
          )}
        </form>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-[calc(var(--desktop-topbar-h)+1.5rem)]">
          <div className="rounded-lg border border-border bg-surface p-4 shadow-card">
            {creating ? (
              <p className="text-caption text-muted">Saving creates a draft. Images, documents and linked products can be added once it exists.</p>
            ) : (
              <PublishPanel product={product} dirty={dirty} />
            )}
            {!readOnly && (
              <Button type="submit" form="product-form" icon={Save} fullWidth className="mt-4" loading={saving} disabled={!creating && !dirty}>
                {creating ? 'Create draft' : 'Save changes'}
              </Button>
            )}
            {!creating && (
              <>
                <Button variant="secondary" icon={Eye} fullWidth className="mt-2" href={`/products/preview?id=${product.id}`}>
                  Preview customer page
                </Button>
                {dirty && <p className="mt-1.5 text-meta text-muted">The preview shows the last saved version.</p>}
              </>
            )}
            {!creating && canPublish && (
              <div className="mt-2 flex flex-col gap-2">
                {product.status !== 'PUBLISHED' && (
                  <Button variant="secondary" icon={Send} fullWidth loading={statusBusy === 'PUBLISHED'} disabled={dirty || Boolean(statusBusy)} onClick={() => changeStatus('PUBLISHED')}>
                    Publish
                  </Button>
                )}
                {product.status === 'PUBLISHED' && (
                  <Button variant="secondary" icon={Undo2} fullWidth loading={statusBusy === 'DRAFT'} disabled={dirty || Boolean(statusBusy)} onClick={() => changeStatus('DRAFT')}>
                    Unpublish
                  </Button>
                )}
                {product.status === 'ARCHIVED' ? (
                  <Button variant="ghost" icon={Undo2} fullWidth loading={statusBusy === 'DRAFT'} disabled={dirty || Boolean(statusBusy)} onClick={() => changeStatus('DRAFT')}>
                    Restore as draft
                  </Button>
                ) : (
                  <Button variant="ghost" icon={Archive} fullWidth loading={statusBusy === 'ARCHIVED'} disabled={dirty || Boolean(statusBusy)} onClick={() => changeStatus('ARCHIVED')}>
                    Archive
                  </Button>
                )}
                {dirty && <p className="text-meta text-muted">Save your changes before changing the status.</p>}
              </div>
            )}
            {!creating && canDelete && deletable && (
              <Button variant="ghost" icon={Trash2} fullWidth className="mt-2 text-danger" onClick={() => setConfirmDelete(true)}>
                Delete draft
              </Button>
            )}
          </div>

          <nav aria-label="Sections" className="hidden rounded-lg border border-border bg-surface p-2 lg:block">
            <ol className="flex flex-col">
              {sections.map((s, i) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="flex h-9 items-center gap-2 rounded-md px-2 text-caption text-muted hover:bg-surface-2 hover:text-fg">
                    <span className="w-5 text-right tabular-nums text-subtle">{i + 1}</span>
                    {s.label}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        </aside>
      </div>

      {/* Phones: the save button follows the page while there are edits. */}
      <AnimatePresence>
        {!readOnly && (creating || dirty) && (
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ duration: duration.base, ease: ease.out }}
            className="sticky z-30 mt-4 flex items-center gap-2 rounded-xl border border-border bg-surface p-2 shadow-pop lg:hidden"
            style={{ bottom: 'calc(var(--toast-offset, 0px) + env(safe-area-inset-bottom) + 0.75rem)' }}
          >
            <p className="flex-1 pl-2 text-caption text-muted">{creating ? 'New draft' : 'Unsaved changes'}</p>
            {!creating && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setForm(baseline);
                  setErrors({});
                }}
                disabled={saving}
              >
                Discard
              </Button>
            )}
            <Button type="submit" form="product-form" size="sm" icon={Save} loading={saving}>
              {creating ? 'Create draft' : 'Save'}
            </Button>
          </motion.div>
        )}
      </AnimatePresence>

      <Dialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Delete this draft?"
        description="It was never published, so nothing refers to it. Its images and documents are deleted too. This cannot be undone."
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
              Keep it
            </Button>
            <Button variant="danger" icon={Trash2} onClick={remove}>
              Delete
            </Button>
          </>
        }
      >
        <p className="pb-2 text-body text-fg">
          <span className="font-mono">{product?.sku}</span> · {product?.name}
        </p>
      </Dialog>
    </>
  );
}

/** Back to the product's details page, or to the list from a new product. */
function BackLink({ productId }) {
  return (
    <Link href={productId ? `/products/view?id=${productId}` : '/products'} className="-ml-2 mb-2 inline-flex h-11 items-center gap-1.5 rounded-md px-2 text-caption text-muted hover:text-fg">
      <ArrowLeft aria-hidden className="size-4" />
      {productId ? 'Product details' : 'Products'}
    </Link>
  );
}

function Section({ n, id, title, description, children }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24 rounded-lg border border-border bg-surface p-4 shadow-card sm:p-5 lg:scroll-mt-28">
      <h2 id={`${id}-title`} className="flex items-baseline gap-2 text-section text-fg">
        <span className="text-caption tabular-nums text-subtle">{n}.</span>
        {title}
      </h2>
      {description && <p className="mt-1 text-caption text-muted">{description}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** What blocks publishing (publishProblems from the API, as of the last save). */
function PublishPanel({ product, dirty }) {
  const problems = product.publishProblems;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-body font-semibold text-fg">Status</p>
        <StatusBadge status={product.status} />
      </div>
      <div>
        <p className="mb-1.5 text-body font-semibold text-fg">Ready to publish</p>
        {problems.length === 0 ? (
          <p className="flex items-start gap-2 text-body text-success">
            <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0" />
            It has a primary category and every required specification.
          </p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {problems.map((p) => (
              <li key={p.field} className="flex items-start gap-2 text-body text-fg">
                <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
                {p.message}
              </li>
            ))}
          </ul>
        )}
        {dirty && <p className="mt-2 text-meta text-muted">As of the last save.</p>}
      </div>
      {product.publishedAt && <p className="text-meta text-muted">First published {formatDateTime(product.publishedAt)}</p>}
    </div>
  );
}

export function EditorSkeleton() {
  return (
    <div role="status" aria-label="Loading">
      <Skeleton className="mb-4 h-5 w-24" />
      <Skeleton className="mb-2 h-8 w-80 max-w-full" />
      <Skeleton className="mb-6 h-4 w-56" />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="flex flex-col gap-4">
          <Skeleton className="h-56" />
          <Skeleton className="h-40" />
        </div>
        <Skeleton className="hidden h-64 lg:block" />
      </div>
    </div>
  );
}
