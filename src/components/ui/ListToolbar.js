'use client';

import { Search, X } from 'lucide-react';

import { cn } from '@/lib/cn';

import { Button } from './Button';
import { Select } from './Select';

/**
 * Search box, filter dropdowns and a "Clear filters" button above a list. On
 * phones the filters sit two to a row; on desktop, in one row.
 *
 * @param {{
 *   search: string, onSearch: (value: string) => void, placeholder: string,
 *   filters?: Array<{ key: string, label: string, value: string, options: Array<{ value: string, label: string }>,
 *     onChange: (value: string) => void }>,
 *   onClear?: () => void, end?: React.ReactNode,
 * }} props
 */
export function ListToolbar({ search, onSearch, placeholder, filters = [], onClear, end, className }) {
  const active = Boolean(search) || filters.some((f) => f.value !== 'ALL');
  return (
    <div className={cn('mb-4 flex flex-col gap-2 lg:flex-row lg:items-center', className)}>
      <div className="relative min-w-0 flex-1">
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-[18px] -translate-y-1/2 text-subtle" />
        <input
          type="search"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          className="h-11 w-full rounded-md border border-border-strong bg-field pr-3 pl-10 text-body text-fg outline-none transition-colors placeholder:text-subtle focus:border-focus focus:ring-3 focus:ring-focus/25 focus-visible:outline-none"
        />
      </div>
      {(filters.length > 0 || end || onClear) && (
        <div className="flex flex-wrap items-center gap-2">
          {filters.map((f) => (
            <Select
              key={f.key}
              aria-label={f.label}
              title={f.label}
              value={f.value}
              onChange={(e) => f.onChange(e.target.value)}
              options={f.options}
              className="min-w-[calc(50%-0.25rem)] flex-1 sm:w-48 sm:min-w-0 sm:flex-none"
            />
          ))}
          {onClear && active && (
            <Button variant="ghost" icon={X} onClick={onClear}>
              Clear filters
            </Button>
          )}
          {end}
        </div>
      )}
    </div>
  );
}

/**
 * Bar shown while rows are selected: the count, the bulk actions and a way out.
 * @param {{ count: number, onClear: () => void, children: React.ReactNode, note?: React.ReactNode }} props
 */
export function SelectionBar({ count, onClear, note, children }) {
  if (!count) return null;
  return (
    <div role="region" aria-label="Bulk actions" className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-primary-border bg-primary-soft px-3 py-2">
      <p className="mr-auto text-body text-fg">
        <span className="font-semibold">{count} selected</span>
        {note && <span className="ml-2 text-muted">{note}</span>}
      </p>
      {children}
      <Button variant="ghost" size="sm" icon={X} onClick={onClear}>
        Clear
      </Button>
    </div>
  );
}
