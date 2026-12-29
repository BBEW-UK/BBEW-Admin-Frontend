'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { Dialog } from '@/components/ui/Dialog';
import { SelectField, TextArea, TextField } from '@/components/ui/Field';
import { errorMessage, fieldErrors } from '@/lib/api/errors';
import { MAX_CATEGORY_DEPTH, SLUG_PATTERN, descendantIds, flattenCategories, slugify, subtreeHeight } from '@/lib/catalogue';
import { taxonomyService } from '@/lib/services/catalogue';

const blank = { name: '', slug: '', parentId: '', description: '', sortOrder: '0', state: 'SHOWN', isFeatured: false, seoTitle: '', seoDescription: '' };

function formFor(target) {
  if (target?.category) {
    const c = target.category;
    return {
      name: c.name,
      slug: c.slug,
      parentId: c.parentId ?? '',
      description: c.description ?? '',
      sortOrder: String(c.sortOrder),
      state: c.isActive ? 'SHOWN' : (c.hiddenReason ?? 'HIDDEN'),
      isFeatured: Boolean(c.isFeatured),
      seoTitle: c.seoTitle ?? '',
      seoDescription: c.seoDescription ?? '',
    };
  }
  return { ...blank, parentId: target?.parent?.id ?? '' };
}

const STATES = [
  { value: 'SHOWN', label: 'Shown in the storefront' },
  { value: 'HIDDEN', label: 'Hidden' },
  { value: 'DRAFT', label: 'Draft (not ready yet)' },
  { value: 'ARCHIVED', label: 'Archived (no longer used)' },
];
/** The API keeps a visible flag and, for hidden categories, why. */
const stateFields = (state) => ({ isActive: state === 'SHOWN', hiddenReason: state === 'DRAFT' || state === 'ARCHIVED' ? state : null });

const optional = (text) => (text.trim() ? text.trim() : null);

/**
 * Add or edit a category. Changing the parent moves the category with its
 * subcategories; parents that would make the tree deeper than three levels, or put the
 * category under itself, are not offered.
 *
 * @param {{ target: null | { category?: any, parent?: any, root?: boolean }, tree: any[] }} props
 */
export function CategoryDialog({ target, tree, onClose, onSaved }) {
  const editing = Boolean(target?.category);
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const [lastTarget, setLastTarget] = useState(target);
  if (target !== lastTarget) {
    setLastTarget(target);
    if (target) {
      setForm(formFor(target));
      setErrors({});
    }
  }

  const flat = flattenCategories(tree);
  const self = editing ? flat.find((c) => c.id === target.category.id) : null;
  const height = self ? subtreeHeight(self) : 1;
  const excluded = new Set(self ? [self.id, ...descendantIds(self)] : []);
  const parents = flat.filter((c) => !excluded.has(c.id) && c.depth + height <= MAX_CATEGORY_DEPTH);

  const set = (field) => (e) => {
    setForm((f) => ({ ...f, [field]: e.target.value }));
    setErrors((x) => ({ ...x, [field]: null, form: null }));
  };

  async function submit(event) {
    event.preventDefault();
    const next = {};
    if (!form.name.trim()) next.name = 'Required.';
    if (form.slug.trim() && !SLUG_PATTERN.test(form.slug.trim())) next.slug = 'Lower-case letters, digits and single hyphens only.';
    if (!/^\d+$/.test(form.sortOrder.trim())) next.sortOrder = 'A whole number (lower comes first).';
    setErrors(next);
    if (Object.keys(next).length) return;

    const body = {
      parentId: form.parentId || null,
      name: form.name.trim(),
      slug: optional(form.slug),
      description: optional(form.description),
      sortOrder: Number(form.sortOrder),
      isFeatured: form.isFeatured,
      seoTitle: optional(form.seoTitle),
      seoDescription: optional(form.seoDescription),
    };

    setSaving(true);
    try {
      if (editing) {
        const before = formFor(target);
        const patch = {};
        for (const [key, value] of Object.entries(body)) {
          const old = key === 'sortOrder' ? Number(before.sortOrder) : key === 'isFeatured' ? before.isFeatured : key === 'parentId' ? before.parentId || null : optional(before[key]);
          if (value !== old && !(key === 'slug' && value === null)) patch[key] = value;
        }
        // Always together: a draft or archived category must be hidden.
        if (form.state !== before.state) Object.assign(patch, stateFields(form.state));
        if (Object.keys(patch).length === 0) {
          onClose();
          return;
        }
        onSaved(await taxonomyService.updateCategory(target.category.id, patch), false);
      } else {
        onSaved(await taxonomyService.createCategory({ ...body, ...stateFields(form.state) }), true);
      }
    } catch (error) {
      const code = error?.code;
      setErrors({
        ...fieldErrors(error),
        ...(code === 'SLUG_TAKEN' || code === 'SLUG_REQUIRED' ? { slug: errorMessage(error) } : {}),
        ...(code === 'NAME_TAKEN' ? { name: errorMessage(error) } : {}),
        ...(code === 'CATEGORY_DEPTH_EXCEEDED' || code === 'CATEGORY_CYCLE' ? { parentId: errorMessage(error) } : {}),
        form: ['SLUG_TAKEN', 'SLUG_REQUIRED', 'NAME_TAKEN', 'CATEGORY_DEPTH_EXCEEDED', 'CATEGORY_CYCLE', 'VALIDATION_ERROR'].includes(code)
          ? null
          : errorMessage(error),
      });
    } finally {
      setSaving(false);
    }
  }

  const title = editing ? `Edit ${target.category.name}` : target?.parent ? `Add a subcategory to ${target.parent.name}` : 'Add category';

  return (
    <Dialog
      open={Boolean(target)}
      onClose={() => !saving && onClose()}
      size="lg"
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="category-form" loading={saving}>
            {editing ? 'Save' : 'Add category'}
          </Button>
        </>
      }
    >
      <form id="category-form" onSubmit={submit} noValidate className="flex flex-col gap-4 pb-2">
        {errors.form && (
          <p role="alert" className="rounded-md border border-danger/40 bg-danger-soft px-3 py-2.5 text-body text-fg">
            {errors.form}
          </p>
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
            hint={editing ? undefined : 'Leave empty to make one from the name.'}
          />
          <SelectField
            label="Parent"
            value={form.parentId}
            onChange={set('parentId')}
            error={errors.parentId}
            options={[{ value: '', label: 'None (top level)' }, ...parents.map((c) => ({ value: c.id, label: c.path }))]}
            hint={editing && height > 1 ? 'Its subcategories move with it.' : undefined}
          />
          <TextField label="Sort order" inputMode="numeric" value={form.sortOrder} onChange={set('sortOrder')} error={errors.sortOrder} hint="Lower numbers come first." />
        </div>
        <TextArea label="Description" value={form.description} onChange={set('description')} maxLength={2000} />
        <SelectField label="Visibility" value={form.state} onChange={set('state')} options={STATES} hint="Hidden, draft and archived categories keep their products but aren't listed in the menus." />
        <Checkbox
          label="Featured"
          description="Pinned in the storefront menu and on the home page."
          checked={form.isFeatured}
          onChange={(e) => setForm((f) => ({ ...f, isFeatured: e.target.checked }))}
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField label="SEO title" value={form.seoTitle} onChange={set('seoTitle')} maxLength={200} />
          <TextField label="SEO description" value={form.seoDescription} onChange={set('seoDescription')} maxLength={500} />
        </div>
      </form>
    </Dialog>
  );
}
