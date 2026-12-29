'use client';

import { Plus, Tags } from 'lucide-react';
import { useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { TextField } from '@/components/ui/Field';
import { KpiGrid } from '@/components/ui/KpiCards';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/States';
import { TagChip } from '@/components/ui/TagChip';
import { useAuth } from '@/lib/auth/AuthProvider';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { SLUG_PATTERN } from '@/lib/catalogue';
import { formatInteger } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { MERCHANDISING_FEATURES, taxonomyService } from '@/lib/services/catalogue';

import { FormError, RowActions, saveErrors } from './shared';
import { TagColourPicker } from './TagColourPicker';

const byName = (a, b) => a.name.localeCompare(b.name);

const mostUsed = (tags) => tags.reduce((best, t) => (!best || t.productCount > best.productCount ? t : best), null);

const KPI_CARDS = [
  { id: 'total', label: 'Total tags', value: (d) => d.tags.length, caption: () => 'Labels across categories' },
  { id: 'active', label: 'Active tags', value: (d) => d.extras?.active ?? null, caption: () => 'Shown on the storefront', captionTone: 'success' },
  { id: 'tagged', label: 'Tagged products', value: (d) => d.extras?.taggedProducts ?? null, caption: () => 'With at least one tag' },
  {
    id: 'untagged',
    label: 'Untagged',
    value: (d) => d.extras?.untaggedProducts ?? null,
    caption: () => 'Products without a tag',
    captionTone: 'warning',
  },
  {
    id: 'top',
    label: 'Most used',
    value: (d) => mostUsed(d.tags)?.name ?? 'None',
    caption: (d) => (mostUsed(d.tags) ? `${formatInteger(mostUsed(d.tags).productCount)} products` : 'No tags yet'),
  },
  { id: 'unused', label: 'Unused tags', value: (d) => d.tags.filter((t) => t.productCount === 0).length, caption: () => 'On no products' },
];

/** Tags (GET /admin/catalogue/tags). Deleting a tag also takes it off its products. */
export function TagsPanel() {
  const { can } = useAuth();
  const { toast, undoable } = useToast();
  const canEdit = can(PERMISSIONS.CATALOGUE_EDIT);
  const canDelete = can(PERMISSIONS.CATALOGUE_DELETE);
  const tags = useResource(() => taxonomyService.listTags(), []);
  const stamp = (tags.data ?? []).map((t) => `${t.id}${t.productCount}`).join();
  const extras = useResource(() => taxonomyService.tagExtras(), [stamp]);
  const kpiData = tags.data && (extras.data !== undefined || extras.error) ? { tags: tags.data, extras: extras.data ?? null } : undefined;
  const [name, setName] = useState('');
  const [colour, setColour] = useState(null);
  const [addError, setAddError] = useState(null);
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState(null);

  async function add(event) {
    event.preventDefault();
    if (!name.trim()) {
      setAddError('Type a name.');
      return;
    }
    setAdding(true);
    try {
      const tag = await taxonomyService.createTag({ name: name.trim(), slug: null, ...(MERCHANDISING_FEATURES.tagColour && { colour }) });
      tags.setData((list) => [...(list ?? []), tag].sort(byName));
      setName('');
      setColour(null);
      setAddError(null);
    } catch (error) {
      const errors = saveErrors(error);
      setAddError(errors.name ?? errors.slug ?? errors.form);
    } finally {
      setAdding(false);
    }
  }

  function remove(tag) {
    const before = tags.data;
    tags.setData((list) => list.filter((t) => t.id !== tag.id));
    undoable({
      title: `Deleted ${tag.name}`,
      description: tag.productCount ? `Removed from ${tag.productCount} products.` : undefined,
      onUndo: () => tags.setData(before),
      onCommit: () => taxonomyService.deleteTag(tag.id),
    });
  }

  return (
    <>
      {!tags.error && <KpiGrid label="Tag summary" columns={6} cards={KPI_CARDS} data={kpiData} />}
      {canEdit && (
        <form onSubmit={add} noValidate className="mb-4 rounded-lg border border-border bg-surface p-4 shadow-card">
          <div className="flex items-start gap-2">
          <TextField
            aria-label="New tag name"
            placeholder="New tag, e.g. LSZH"
            value={name}
            maxLength={80}
            onChange={(e) => {
              setName(e.target.value);
              setAddError(null);
            }}
            error={addError}
            className="flex-1"
          />
          <Button type="submit" icon={Plus} loading={adding}>
            Add tag
          </Button>
          </div>
          {MERCHANDISING_FEATURES.tagColour && name.trim() && (
            <div className="mt-4">
              <TagColourPicker name={name} value={colour} onChange={setColour} />
            </div>
          )}
        </form>
      )}
      {tags.error ? (
        <ErrorState error={tags.error} onRetry={tags.reload} />
      ) : !tags.data ? (
        <ListSkeleton rows={4} />
      ) : tags.data.length === 0 ? (
        <EmptyState icon={Tags} title="No tags yet" description="Tags group products across categories, e.g. “Best seller” or “LSZH”." />
      ) : (
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {tags.data.map((tag) => (
            <li key={tag.id} className="flex items-center gap-2 rounded-lg border border-border bg-surface py-1 pr-1 pl-3 shadow-card">
              <div className="min-w-0 flex-1 py-1.5">
                <p className="flex">{tag.colour ? <TagChip name={tag.name} colour={tag.colour} /> : <span className="truncate text-body font-semibold text-fg">{tag.name}</span>}</p>
                <p className="mt-1 truncate text-meta text-muted">
                  {formatInteger(tag.productCount)} {tag.productCount === 1 ? 'product' : 'products'}
                </p>
              </div>
              <RowActions name={tag.name} onEdit={canEdit ? () => setRenaming(tag) : null} onDelete={canDelete ? () => remove(tag) : null} />
            </li>
          ))}
        </ul>
      )}

      <TagDialog
        tag={renaming}
        onClose={() => setRenaming(null)}
        onSaved={(saved) => {
          tags.setData((list) => list.map((t) => (t.id === saved.id ? saved : t)).sort(byName));
          setRenaming(null);
          toast({ title: `Saved ${saved.name}`, tone: 'success' });
        }}
      />
    </>
  );
}

function TagDialog({ tag, onClose, onSaved }) {
  const [form, setForm] = useState({ name: '', slug: '', colour: null });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const [lastId, setLastId] = useState(null);
  if ((tag?.id ?? null) !== lastId) {
    setLastId(tag?.id ?? null);
    if (tag) {
      setForm({ name: tag.name, slug: tag.slug, colour: tag.colour ?? null });
      setErrors({});
    }
  }

  async function submit(event) {
    event.preventDefault();
    const next = {};
    if (!form.name.trim()) next.name = 'Required.';
    if (!SLUG_PATTERN.test(form.slug.trim())) next.slug = 'Lower-case letters, digits and single hyphens only.';
    setErrors(next);
    if (Object.keys(next).length) return;
    const body = {};
    if (form.name.trim() !== tag.name) body.name = form.name.trim();
    if (form.slug.trim() !== tag.slug) body.slug = form.slug.trim();
    if (form.colour !== (tag.colour ?? null)) body.colour = form.colour;
    if (!Object.keys(body).length) {
      onClose();
      return;
    }
    setSaving(true);
    try {
      onSaved(await taxonomyService.updateTag(tag.id, body));
    } catch (error) {
      setErrors(saveErrors(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={Boolean(tag)}
      onClose={() => !saving && onClose()}
      title="Edit tag"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="tag-form" loading={saving}>
            Save
          </Button>
        </>
      }
    >
      <form id="tag-form" onSubmit={submit} noValidate className="flex flex-col gap-4 pb-2">
        <FormError message={errors.form} />
        <TextField label="Name" value={form.name} maxLength={80} error={errors.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} data-autofocus />
        <TextField label="URL slug" value={form.slug} maxLength={100} error={errors.slug} inputClassName="font-mono" onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))} />
        {MERCHANDISING_FEATURES.tagColour && <TagColourPicker name={form.name} value={form.colour} onChange={(colour) => setForm((f) => ({ ...f, colour }))} />}
      </form>
    </Dialog>
  );
}
