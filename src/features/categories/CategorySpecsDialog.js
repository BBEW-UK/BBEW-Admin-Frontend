'use client';

import { ArrowDown, ArrowUp, X } from 'lucide-react';
import { useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { Dialog } from '@/components/ui/Dialog';
import { SelectField } from '@/components/ui/Field';
import { ErrorState, ListSkeleton } from '@/components/ui/States';
import { errorMessage } from '@/lib/api/errors';
import { ATTRIBUTE_TYPE_LABELS, FILTERABLE_TYPES } from '@/lib/catalogue';
import { useResource } from '@/lib/hooks/useResource';
import { taxonomyService } from '@/lib/services/catalogue';

const iconButton =
  'grid size-11 shrink-0 place-items-center rounded-md text-muted transition-colors hover:bg-surface-2 hover:text-fg disabled:pointer-events-none disabled:opacity-40';

/**
 * A category's own specifications (PUT /categories/:id/attributes replaces the list, in
 * display order) and the ones it inherits from its parents (read only here; change them
 * on the parent). Required: needed before a product can be published. Filter: offered on
 * the storefront (not for text specifications).
 */
export function CategorySpecsDialog({ category, canEdit, onClose }) {
  const { toast } = useToast();
  const open = Boolean(category);
  const detail = useResource(() => (category ? taxonomyService.getCategory(category.id) : Promise.resolve(null)), [category?.id ?? '']);
  const attributes = useResource(() => (open && canEdit ? taxonomyService.listAttributes() : Promise.resolve(null)), [open, canEdit]);
  const [rules, setRules] = useState(null);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  // Edit a copy of the loaded list; start again when another category opens.
  const [loadedFrom, setLoadedFrom] = useState(null);
  if (detail.data && detail.data !== loadedFrom) {
    setLoadedFrom(detail.data);
    setRules(detail.data.attributes.map(({ attributeId, code, name, dataType, unit, isRequired, isFilterable }) => ({ attributeId, code, name, dataType, unit, isRequired, isFilterable })));
    setError(null);
  }
  const [lastId, setLastId] = useState(category?.id);
  if (category?.id !== lastId) {
    setLastId(category?.id);
    setRules(null);
    setLoadedFrom(null);
  }

  const ready = detail.data && rules && detail.data.id === category?.id;
  const own = new Set(rules?.map((r) => r.attributeId));
  const addable = (attributes.data ?? []).filter((a) => !own.has(a.id));

  function patch(index, change) {
    setRules((list) => list.map((r, i) => (i === index ? { ...r, ...change } : r)));
    setError(null);
  }

  function move(index, delta) {
    setRules((list) => {
      const next = [...list];
      [next[index], next[index + delta]] = [next[index + delta], next[index]];
      return next;
    });
  }

  function add(attributeId) {
    const a = attributes.data.find((x) => x.id === attributeId);
    if (!a) return;
    setRules((list) => [...list, { attributeId: a.id, code: a.code, name: a.name, dataType: a.dataType, unit: a.unit, isRequired: false, isFilterable: false }]);
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await taxonomyService.setCategoryAttributes(
        category.id,
        rules.map(({ attributeId, isRequired, isFilterable }) => ({ attributeId, isRequired, isFilterable })),
      );
      toast({ title: `Specifications saved for ${category.name}`, tone: 'success' });
      onClose();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={() => !saving && onClose()}
      size="lg"
      title={category ? `Specifications: ${category.name}` : 'Specifications'}
      description="Products in this category and its subcategories get these specifications."
      footer={
        canEdit ? (
          <>
            <Button variant="secondary" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={save} loading={saving} disabled={!ready}>
              Save
            </Button>
          </>
        ) : (
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        )
      }
    >
      {detail.error ? (
        <ErrorState error={detail.error} onRetry={detail.reload} />
      ) : !ready ? (
        <ListSkeleton rows={3} />
      ) : (
        <div className="flex flex-col gap-5 pb-2">
          {error && (
            <p role="alert" className="rounded-md border border-danger/40 bg-danger-soft px-3 py-2.5 text-body text-fg">
              {error}
            </p>
          )}

          <section>
            <h3 className="mb-2 text-body font-medium text-fg">This category</h3>
            {rules.length === 0 ? (
              <p className="text-caption text-muted">None of its own yet.</p>
            ) : (
              <ol className="flex flex-col gap-2">
                {rules.map((rule, index) => (
                  <li key={rule.attributeId} className="flex flex-col gap-1 rounded-md border border-border p-2 pl-3 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-body font-medium text-fg">
                        {rule.name}
                        {rule.unit && <span className="font-normal text-muted"> ({rule.unit})</span>}
                      </p>
                      <p className="truncate text-meta text-muted">
                        <span className="font-mono">{rule.code}</span> · {ATTRIBUTE_TYPE_LABELS[rule.dataType]}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3">
                      <Checkbox label="Required" checked={rule.isRequired} disabled={!canEdit} onChange={(e) => patch(index, { isRequired: e.target.checked })} />
                      <Checkbox
                        label="Filter"
                        checked={rule.isFilterable}
                        disabled={!canEdit || !FILTERABLE_TYPES.has(rule.dataType)}
                        onChange={(e) => patch(index, { isFilterable: e.target.checked })}
                      />
                      {canEdit && (
                        <div className="flex">
                          <button type="button" className={iconButton} disabled={index === 0} onClick={() => move(index, -1)} aria-label={`Move ${rule.name} up`}>
                            <ArrowUp aria-hidden className="size-4" />
                          </button>
                          <button type="button" className={iconButton} disabled={index === rules.length - 1} onClick={() => move(index, 1)} aria-label={`Move ${rule.name} down`}>
                            <ArrowDown aria-hidden className="size-4" />
                          </button>
                          <button
                            type="button"
                            className={`${iconButton} hover:text-danger`}
                            onClick={() => setRules((list) => list.filter((_, i) => i !== index))}
                            aria-label={`Remove ${rule.name}`}
                          >
                            <X aria-hidden className="size-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            )}
            {canEdit && (
              <SelectField
                label="Add a specification"
                className="mt-3"
                value=""
                onChange={(e) => add(e.target.value)}
                options={[
                  { value: '', label: attributes.data ? (addable.length ? 'Choose a specification…' : 'Every specification is already listed') : 'Loading…' },
                  ...addable.map((a) => ({ value: a.id, label: `${a.name}${a.unit ? ` (${a.unit})` : ''} · ${ATTRIBUTE_TYPE_LABELS[a.dataType]}` })),
                ]}
                hint="Create new specifications under Catalogue setup."
              />
            )}
          </section>

          {detail.data.inheritedAttributes.length > 0 && (
            <section>
              <h3 className="mb-2 text-body font-medium text-fg">Inherited from parents</h3>
              <ul className="flex flex-col divide-y divide-border rounded-md border border-border">
                {detail.data.inheritedAttributes.map((rule) => (
                  <li key={`${rule.fromCategory.id}-${rule.attributeId}`} className="flex flex-wrap items-center gap-2 px-3 py-2.5">
                    <span className="min-w-0 flex-1 text-body text-fg">
                      {rule.name}
                      <span className="text-meta text-muted"> · from {rule.fromCategory.name}</span>
                    </span>
                    {rule.isRequired && <Badge tone="warning">Required</Badge>}
                    {rule.isFilterable && <Badge tone="info">Filter</Badge>}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </Dialog>
  );
}
