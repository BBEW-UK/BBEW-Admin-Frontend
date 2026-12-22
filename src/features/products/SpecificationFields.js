'use client';

import { useMemo } from 'react';

import { SelectField, TextField } from '@/components/ui/Field';
import { ErrorState, Skeleton } from '@/components/ui/States';
import { useResource } from '@/lib/hooks/useResource';
import { NOT_APPLICABLE } from '@/lib/productSpreadsheet';
import { taxonomyService } from '@/lib/services/catalogue';

/** A specification value from the API → form text ('' when empty, 'yes'/'no' for yes/no). */
export function specToText(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean') return value ? 'yes' : 'no';
  return String(value);
}

/**
 * Form text → API value. Options are sent as their text (the API accepts the id or the
 * value). Throws a message for a value that can't be right.
 */
export function specFromText(dataType, text) {
  const t = text.trim();
  if (!t) return null;
  if (dataType === 'NUMBER') {
    const n = Number(t);
    if (!Number.isFinite(n)) throw new Error('Enter a number, e.g. 2.5.');
    return n;
  }
  if (dataType === 'BOOLEAN') return t === 'yes';
  return t;
}

/**
 * The specifications that apply to the chosen categories (their own and inherited ones,
 * from GET /categories/:id), required if any category requires it, in the categories'
 * order. Values for specifications that no longer apply are listed after them, so they
 * can be removed.
 *
 * @param {string[]} categoryIds
 * @param {Array<any>} saved  product.specifications from the API ([] for a new product)
 */
export function useApplicableSpecs(categoryIds, saved) {
  const ids = [...new Set(categoryIds.filter(Boolean))].sort();
  const details = useResource(() => Promise.all(ids.map((id) => taxonomyService.getCategory(id))), [ids.join(',')]);

  const specs = useMemo(() => {
    if (!details.data) return null;
    const rules = new Map();
    for (const category of details.data) {
      for (const rule of [...category.attributes, ...category.inheritedAttributes]) {
        const current = rules.get(rule.attributeId);
        rules.set(rule.attributeId, {
          attributeId: rule.attributeId,
          code: rule.code,
          name: rule.name,
          dataType: rule.dataType,
          unit: rule.unit,
          isRequired: (current?.isRequired ?? false) || rule.isRequired,
          sortOrder: Math.min(current?.sortOrder ?? Infinity, rule.sortOrder),
          applies: true,
        });
      }
    }
    const applying = [...rules.values()].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
    const leftovers = saved
      .filter((s) => !rules.has(s.attributeId) && s.value !== null)
      .map((s) => ({ ...s, isRequired: false, applies: false }));
    return [...applying, ...leftovers];
  }, [details.data, saved]);

  return { specs, error: details.error, reload: details.reload };
}

/**
 * Inputs for each specification. `values` and `onChange` use form text keyed by
 * attribute id; `attributes` (GET /attributes) supplies the option lists.
 */
export function SpecificationFields({ specs, error, onRetry, attributes, values, errors, onChange, disabled, hasCategories }) {
  const options = useMemo(() => new Map((attributes ?? []).map((a) => [a.id, a.options])), [attributes]);

  if (!hasCategories) {
    return <p className="text-caption text-muted">Choose a category first. Each category decides which specifications a product has.</p>;
  }
  if (error) return <ErrorState error={error} onRetry={onRetry} />;
  if (!specs) {
    return (
      <div role="status" aria-label="Loading specifications" className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Skeleton className="h-16" />
        <Skeleton className="h-16" />
      </div>
    );
  }
  if (specs.length === 0) {
    return <p className="text-caption text-muted">The chosen categories have no specifications. Add them under Categories.</p>;
  }

  return (
    <>
    <p className="mb-3 text-caption text-muted">
      A blank field is {NOT_APPLICABLE}: staff see {NOT_APPLICABLE}, and the storefront doesn’t show the field at all.
    </p>
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {specs.map((spec) => {
        const id = spec.attributeId;
        const label = `${spec.name}${spec.unit ? ` (${spec.unit})` : ''}${spec.isRequired ? ' *' : ''}`;
        const hint = !spec.applies ? 'No longer applies to the categories. Clear it to remove the value.' : undefined;
        const common = { label, value: values[id] ?? '', error: errors[`spec:${id}`], disabled, hint };
        const change = (e) => onChange(id, e.target.value);

        if (spec.dataType === 'BOOLEAN') {
          return (
            <SelectField
              key={id}
              {...common}
              onChange={change}
              options={[
                { value: '', label: NOT_APPLICABLE },
                { value: 'yes', label: 'Yes' },
                { value: 'no', label: 'No' },
              ]}
            />
          );
        }
        if (spec.dataType === 'OPTION') {
          const list = options.get(id) ?? [];
          const current = values[id] ?? '';
          const known = list.some((o) => o.value === current);
          return (
            <SelectField
              key={id}
              {...common}
              onChange={change}
              options={[
                { value: '', label: NOT_APPLICABLE },
                ...(current && !known ? [{ value: current, label: current }] : []),
                ...list.map((o) => ({ value: o.value, label: o.value })),
              ]}
            />
          );
        }
        return (
          <TextField
            key={id}
            {...common}
            onChange={change}
            placeholder={NOT_APPLICABLE}
            inputMode={spec.dataType === 'NUMBER' ? 'decimal' : undefined}
            maxLength={spec.dataType === 'TEXT' ? 500 : undefined}
            autoComplete="off"
          />
        );
      })}
    </div>
    </>
  );
}
