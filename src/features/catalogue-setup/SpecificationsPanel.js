'use client';

import { ArrowDown, ArrowUp, Plus, SlidersHorizontal, X } from 'lucide-react';
import { useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { SelectField, TextField } from '@/components/ui/Field';
import { KpiGrid } from '@/components/ui/KpiCards';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/States';
import { useAuth } from '@/lib/auth/AuthProvider';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { errorMessage } from '@/lib/api/errors';
import { ATTRIBUTE_CODE_PATTERN, ATTRIBUTE_TYPES, ATTRIBUTE_TYPE_LABELS } from '@/lib/catalogue';
import { useResource } from '@/lib/hooks/useResource';
import { taxonomyService } from '@/lib/services/catalogue';

import { FormError, RowActions, Toolbar, iconButton, optional, saveErrors } from './shared';

const byName = (a, b) => a.name.localeCompare(b.name);

const ofType = (list, type) => list.filter((a) => a.dataType === type).length;

const KPI_CARDS = [
  { id: 'total', label: 'Total specifications', value: (d) => d.length, caption: () => 'Defined for the catalogue' },
  {
    id: 'option',
    label: 'Choice lists',
    value: (d) => ofType(d, 'OPTION'),
    caption: (d) => `${d.filter((a) => a.dataType === 'OPTION').reduce((sum, a) => sum + a.options.length, 0)} choices in all`,
  },
  { id: 'number', label: 'Numbers', value: (d) => ofType(d, 'NUMBER'), caption: () => 'Measured values' },
  { id: 'text', label: 'Text', value: (d) => ofType(d, 'TEXT'), caption: () => 'Free text values' },
  { id: 'boolean', label: 'Yes / no', value: (d) => ofType(d, 'BOOLEAN'), caption: () => 'Simple flags' },
  { id: 'unit', label: 'With a unit', value: (d) => d.filter((a) => a.unit).length, caption: () => 'e.g. mm², A, W' },
];

/**
 * Specification definitions (GET /admin/catalogue/attributes) are the product spreadsheet's
 * dynamic columns (ADR 0012): adding one adds a column to the template, renaming changes
 * its label, deleting removes the column and every value. The code is permanent (column
 * header, storefront filters). Assign them to categories under Categories. The type can't
 * change once products have values.
 */
export function SpecificationsPanel() {
  const { can } = useAuth();
  const { toast } = useToast();
  const canEdit = can(PERMISSIONS.CATALOGUE_EDIT);
  const canDelete = can(PERMISSIONS.CATALOGUE_DELETE);
  const attributes = useResource(() => taxonomyService.listAttributes(), []);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const term = search.trim().toLowerCase();
  const shown = (attributes.data ?? []).filter((a) => !term || a.name.toLowerCase().includes(term) || a.code.includes(term));

  return (
    <>
      <p className="mb-3 max-w-3xl text-caption text-muted">
        Each specification is a column in the product spreadsheet and a field on the product form, shown for the categories it’s
        assigned to. Adding, renaming or deleting one changes the next template you download. A blank value is N/A: staff see
        N/A, and the storefront leaves the field out.
      </p>
      {!attributes.error && <KpiGrid label="Specification summary" columns={6} cards={KPI_CARDS} data={attributes.data} />}
      <Toolbar
        search={search}
        onSearch={setSearch}
        placeholder="Search specifications"
        addLabel="Add specification"
        onAdd={canEdit ? () => setEditing({}) : null}
      />
      {attributes.error ? (
        <ErrorState error={attributes.error} onRetry={attributes.reload} />
      ) : !attributes.data ? (
        <ListSkeleton rows={5} />
      ) : shown.length === 0 ? (
        <EmptyState
          icon={SlidersHorizontal}
          title={term ? 'No specifications match' : 'No specifications yet'}
          description={term ? undefined : 'Specifications describe products, e.g. cross-section (mm²) or IP rating, and become storefront filters.'}
        />
      ) : (
        <ul className="grid grid-cols-1 gap-2 lg:grid-cols-2">
          {shown.map((a) => (
            <li key={a.id} className="flex items-center gap-2 rounded-lg border border-border bg-surface py-1 pr-1 pl-3 shadow-card">
              <div className="min-w-0 flex-1 py-1.5">
                <p className="flex flex-wrap items-center gap-1.5">
                  <span className="truncate text-body font-medium text-fg">
                    {a.name}
                    {a.unit && <span className="font-normal text-muted"> ({a.unit})</span>}
                  </span>
                  <Badge>{ATTRIBUTE_TYPE_LABELS[a.dataType]}</Badge>
                </p>
                <p className="truncate text-meta text-muted">
                  <span className="font-mono">{a.code}</span>
                  {a.dataType === 'OPTION' && ` · ${a.options.map((o) => o.value).join(', ') || 'no options'}`}
                </p>
              </div>
              <RowActions name={a.name} onEdit={canEdit ? () => setEditing(a) : null} onDelete={canDelete ? () => setDeleting(a) : null} />
            </li>
          ))}
        </ul>
      )}

      <DeleteSpecificationDialog
        attribute={deleting}
        onClose={() => setDeleting(null)}
        onDeleted={(gone) => {
          attributes.setData((list) => (list ?? []).filter((a) => a.id !== gone.id));
          setDeleting(null);
          toast({ title: `Deleted ${gone.name}`, tone: 'success' });
        }}
      />
      <SpecificationDialog
        attribute={editing}
        onClose={() => setEditing(null)}
        onSaved={(saved, created) => {
          attributes.setData((list) => [...(list ?? []).filter((a) => a.id !== saved.id), saved].sort(byName));
          setEditing(null);
          toast({ title: created ? `Added ${saved.name}` : `Saved ${saved.name}`, tone: 'success' });
        }}
      />
    </>
  );
}

const blank = { code: '', name: '', dataType: 'TEXT', unit: '', description: '', options: [] };
let optionKey = 0;
const withKey = (option) => ({ ...option, key: (optionKey += 1) });

function SpecificationDialog({ attribute, onClose, onSaved }) {
  const editing = Boolean(attribute?.id);
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const usage = useResource(() => (editing ? taxonomyService.getAttribute(attribute.id) : Promise.resolve(null)), [attribute?.id ?? '']);

  const [lastId, setLastId] = useState(undefined);
  const id = attribute ? (attribute.id ?? 'new') : null;
  if (id !== lastId) {
    setLastId(id);
    if (attribute) {
      setForm(
        attribute.id
          ? {
              code: attribute.code,
              name: attribute.name,
              dataType: attribute.dataType,
              unit: attribute.unit ?? '',
              description: attribute.description ?? '',
              options: attribute.options.map((o) => withKey({ id: o.id, value: o.value })),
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
  const setOptions = (update) => {
    setForm((f) => ({ ...f, options: update(f.options) }));
    setErrors((x) => ({ ...x, options: null, form: null }));
  };
  const used = usage.data?.productCount ?? 0;

  async function submit(event) {
    event.preventDefault();
    const next = {};
    if (!editing && !ATTRIBUTE_CODE_PATTERN.test(form.code.trim())) {
      next.code = 'Lower-case letters, digits and _, starting with a letter (50 at most).';
    }
    if (!form.name.trim()) next.name = 'Required.';
    const options = form.options.map((o) => ({ ...(o.id ? { id: o.id } : {}), value: o.value.trim() }));
    if (form.dataType === 'OPTION') {
      if (options.length === 0) next.options = 'Add at least one option.';
      else if (options.some((o) => !o.value)) next.options = 'Options cannot be empty.';
      else if (new Set(options.map((o) => o.value.toLowerCase())).size !== options.length) next.options = 'Each option must be different.';
    }
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      if (editing) {
        const body = {};
        if (form.name.trim() !== attribute.name) body.name = form.name.trim();
        if (form.dataType !== attribute.dataType) body.dataType = form.dataType;
        if (optional(form.unit) !== attribute.unit) body.unit = optional(form.unit);
        if (optional(form.description) !== attribute.description) body.description = optional(form.description);
        const before = attribute.options.map((o) => ({ id: o.id, value: o.value }));
        if (form.dataType === 'OPTION' && JSON.stringify(options) !== JSON.stringify(before)) body.options = options;
        if (!Object.keys(body).length) {
          onClose();
          return;
        }
        onSaved(await taxonomyService.updateAttribute(attribute.id, body), false);
      } else {
        onSaved(
          await taxonomyService.createAttribute({
            code: form.code.trim(),
            name: form.name.trim(),
            dataType: form.dataType,
            unit: optional(form.unit),
            description: optional(form.description),
            options: form.dataType === 'OPTION' ? options : [],
          }),
          true,
        );
      }
    } catch (error) {
      const code = error?.code;
      if (code === 'INVALID_ATTRIBUTE_OPTIONS') setErrors({ options: error.message });
      else if (code === 'ATTRIBUTE_TYPE_LOCKED') setErrors({ dataType: saveErrors(error).form });
      else setErrors(saveErrors(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={Boolean(attribute)}
      onClose={() => !saving && onClose()}
      size="lg"
      title={editing ? `Edit ${attribute.name}` : 'Add specification'}
      description={
        editing && usage.data ? `Used by ${usage.data.productCount} products and ${usage.data.categoryCount} categories.` : undefined
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="spec-form" loading={saving}>
            {editing ? 'Save' : 'Add specification'}
          </Button>
        </>
      }
    >
      <form id="spec-form" onSubmit={submit} noValidate className="flex flex-col gap-4 pb-2">
        <FormError message={errors.form} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField label="Name" value={form.name} onChange={set('name')} error={errors.name} maxLength={120} placeholder="Cross-section" data-autofocus />
          <TextField
            label="Code"
            value={form.code}
            onChange={set('code')}
            error={errors.code}
            maxLength={50}
            disabled={editing}
            inputClassName="font-mono"
            placeholder="cross_section"
            hint={editing ? 'Codes are permanent.' : 'Permanent. The spreadsheet column header and the storefront filter key.'}
          />
          <SelectField
            label="Type"
            value={form.dataType}
            onChange={set('dataType')}
            error={errors.dataType}
            disabled={editing && used > 0}
            options={ATTRIBUTE_TYPES.map((t) => ({ value: t, label: ATTRIBUTE_TYPE_LABELS[t] }))}
            hint={editing && used > 0 ? 'Products have values, so the type is fixed.' : undefined}
          />
          <TextField label="Unit (optional)" value={form.unit} onChange={set('unit')} maxLength={30} placeholder="mm², A, W" />
        </div>
        <TextField label="Description (optional)" value={form.description} onChange={set('description')} maxLength={500} />

        {form.dataType === 'OPTION' && (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1.5 text-label font-medium text-fg">Options</legend>
            {form.options.map((option, index) => (
              <div key={option.key} className="flex items-center gap-1">
                <TextField
                  aria-label={`Option ${index + 1}`}
                  value={option.value}
                  maxLength={120}
                  className="flex-1"
                  onChange={(e) => setOptions((list) => list.map((o, i) => (i === index ? { ...o, value: e.target.value } : o)))}
                />
                <button type="button" className={iconButton} disabled={index === 0} aria-label="Move up" onClick={() => setOptions((list) => swap(list, index, -1))}>
                  <ArrowUp aria-hidden className="size-4" />
                </button>
                <button
                  type="button"
                  className={iconButton}
                  disabled={index === form.options.length - 1}
                  aria-label="Move down"
                  onClick={() => setOptions((list) => swap(list, index, 1))}
                >
                  <ArrowDown aria-hidden className="size-4" />
                </button>
                <button
                  type="button"
                  className={`${iconButton} hover:text-danger`}
                  aria-label={`Remove option ${option.value || index + 1}`}
                  onClick={() => setOptions((list) => list.filter((_, i) => i !== index))}
                >
                  <X aria-hidden className="size-4" />
                </button>
              </div>
            ))}
            {errors.options && <p className="text-body font-medium text-danger">{errors.options}</p>}
            <Button variant="secondary" size="sm" icon={Plus} className="self-start" onClick={() => setOptions((list) => [...list, withKey({ value: '' })])}>
              Add option
            </Button>
            {editing && <p className="text-meta text-muted">Options that products use can be renamed but not removed.</p>}
          </fieldset>
        )}
      </form>
    </Dialog>
  );
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/**
 * Deletes a specification with everything that uses it (ADR 0012). Shows how many
 * products and categories use it; when any do, the admin types its name to confirm.
 */
function DeleteSpecificationDialog({ attribute, onClose, onDeleted }) {
  const [typed, setTyped] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const usage = useResource(() => (attribute ? taxonomyService.getAttribute(attribute.id) : Promise.resolve(null)), [attribute?.id ?? '']);

  const [lastId, setLastId] = useState(null);
  if ((attribute?.id ?? null) !== lastId) {
    setLastId(attribute?.id ?? null);
    setTyped('');
    setError(null);
  }

  const products = usage.data?.productCount ?? 0;
  const categories = usage.data?.categoryCount ?? 0;
  const inUse = products > 0 || categories > 0;
  const matches = typed.trim().toLowerCase() === (attribute?.name ?? '').trim().toLowerCase();
  const ready = Boolean(usage.data) && (!inUse || matches);

  async function confirm(event) {
    event.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      await taxonomyService.deleteAttribute(attribute.id, { force: true });
      onDeleted(attribute);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={Boolean(attribute)}
      onClose={() => !busy && onClose()}
      title={attribute ? `Delete ${attribute.name}?` : ''}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="spec-delete-form" variant="danger" loading={busy} disabled={!ready}>
            Delete specification
          </Button>
        </>
      }
    >
      <form id="spec-delete-form" onSubmit={confirm} noValidate className="flex flex-col gap-4 pb-2">
        <FormError message={error} />
        {usage.error ? (
          <ErrorState error={usage.error} onRetry={usage.reload} />
        ) : !usage.data ? (
          <ListSkeleton rows={2} />
        ) : (
          <>
            <div className="flex flex-col gap-2 text-body text-fg">
              <p>This can’t be undone. It removes:</p>
              <ul className="list-disc pl-5 text-muted">
                <li>
                  the <span className="font-mono text-fg">{attribute.code}</span> column from the product spreadsheet and the field from
                  the product form
                </li>
                <li>{plural(categories, 'category rule', 'category rules')} (and any storefront filter on it)</li>
                <li>{plural(products, 'product value', 'product values')}</li>
              </ul>
            </div>
            {inUse && (
              <TextField
                label={`Type “${attribute.name}” to confirm`}
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                autoComplete="off"
                data-autofocus
              />
            )}
          </>
        )}
      </form>
    </Dialog>
  );
}

function swap(list, index, delta) {
  const next = [...list];
  [next[index], next[index + delta]] = [next[index + delta], next[index]];
  return next;
}
