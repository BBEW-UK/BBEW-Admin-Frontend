'use client';

import { Pencil, Plus, Search, Trash2 } from 'lucide-react';

import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import { errorMessage, fieldErrors } from '@/lib/api/errors';
import { cn } from '@/lib/cn';

export const iconButton =
  'grid size-11 shrink-0 place-items-center rounded-md text-muted transition-colors hover:bg-surface-2 hover:text-fg disabled:pointer-events-none disabled:opacity-40';

export const optional = (text) => (text?.trim() ? text.trim() : null);

/** Search box and "Add" button above a setup list. */
export function Toolbar({ search, onSearch, placeholder, addLabel, onAdd }) {
  return (
    <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center">
      {onSearch && (
        <TextField
          aria-label={placeholder}
          type="search"
          icon={Search}
          placeholder={placeholder}
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          className="flex-1"
        />
      )}
      {onAdd && (
        <Button icon={Plus} onClick={onAdd} className={cn(!onSearch && 'self-start')}>
          {addLabel}
        </Button>
      )}
    </div>
  );
}

/** Edit and delete buttons at the end of a row. */
export function RowActions({ name, onEdit, onDelete, children }) {
  return (
    <div className="flex shrink-0 items-center">
      {children}
      {onEdit && (
        <button type="button" className={iconButton} onClick={onEdit} aria-label={`Edit ${name}`} title="Edit">
          <Pencil aria-hidden className="size-4" />
        </button>
      )}
      {onDelete && (
        <button type="button" className={cn(iconButton, 'hover:text-danger')} onClick={onDelete} aria-label={`Delete ${name}`} title="Delete">
          <Trash2 aria-hidden className="size-4" />
        </button>
      )}
    </div>
  );
}

export function FormError({ message }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-md border border-danger/40 bg-danger-soft px-3 py-2.5 text-body text-fg">
      {message}
    </p>
  );
}

/** Field and form errors from a failed save: name/slug clashes go next to their field. */
export function saveErrors(error) {
  const code = error?.code;
  if (code === 'NAME_TAKEN') return { name: errorMessage(error) };
  if (code === 'SLUG_TAKEN' || code === 'SLUG_REQUIRED') return { slug: errorMessage(error) };
  const fields = fieldErrors(error);
  return Object.keys(fields).length ? fields : { form: errorMessage(error) };
}
