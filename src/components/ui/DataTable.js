'use client';

import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { cn } from '@/lib/cn';

import { Checkbox } from './Checkbox';
import { EmptyState, ErrorState, Skeleton } from './States';

/**
 * The designs' data table, mobile first: on phones each row is a card (title, end value,
 * then labelled details); from `lg` it is a table that scrolls sideways inside its card
 * when it is wider than the screen.
 *
 * Columns:
 * - `cell(row)` renders the value; `header` labels it (also the label on phone cards).
 * - `primary: true` marks the identifying column: it links to `rowHref(row)` and is the
 *   card title on phones.
 * - `mobile`: 'subtitle' (under the title), 'end' (top right of the card), 'meta'
 *   (labelled detail, the default) or 'hidden'.
 * - `align: 'right'` for numbers and money.
 *
 * With `rowHref`, the whole row is clickable with the mouse; the primary column holds the
 * real link for keyboard and screen readers.
 *
 * @typedef {{ key: string, header: string, cell: (row: any) => React.ReactNode,
 *   primary?: boolean, mobile?: 'subtitle' | 'end' | 'meta' | 'hidden', align?: 'left' | 'right',
 *   className?: string }} Column
 * @param {{
 *   columns: Column[], rows?: any[], rowKey?: (row: any) => string, rowHref?: (row: any) => string,
 *   onRowOpen?: (row: any) => void,   // instead of rowHref: the row opens a drawer or dialog
 *   caption: string, loading?: boolean, error?: unknown, onRetry?: () => void,
 *   empty?: { title: string, description?: string, action?: React.ReactNode },
 *   selectable?: boolean, selected?: Set<string>, onSelectedChange?: (next: Set<string>) => void,
 *   minWidth?: string, className?: string,
 *   cardColumns?: 2 | 3,   // labelled details to a row on phone cards (3 for short figures)
 *   bare?: boolean,   // no card of its own: inside a flush Panel
 * }} props
 */
export function DataTable({
  columns,
  rows,
  rowKey = (row) => row.id,
  rowHref,
  onRowOpen,
  caption,
  loading = false,
  error,
  onRetry,
  empty = { title: 'Nothing here yet' },
  selectable = false,
  selected,
  onSelectedChange,
  minWidth = '64rem',
  bare = false,
  cardColumns = 2,
  className,
}) {
  const router = useRouter();

  if (error) return <ErrorState error={error} onRetry={onRetry} className={className} />;
  if (!rows || loading) return <TableSkeleton className={cn(bare && 'border-0', className)} />;
  if (rows.length === 0) return <EmptyState {...empty} className={className} />;

  const keys = rows.map(rowKey);
  const allSelected = selectable && keys.length > 0 && keys.every((k) => selected?.has(k));
  const someSelected = selectable && keys.some((k) => selected?.has(k));
  const toggle = (key) => {
    const next = new Set(selected);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    onSelectedChange?.(next);
  };
  /** The header checkbox covers the rows shown; a selection on other pages is kept. */
  const toggleAll = () => {
    const next = new Set(selected);
    for (const key of keys) {
      if (allSelected) next.delete(key);
      else next.add(key);
    }
    onSelectedChange?.(next);
  };

  const primary = columns.find((c) => c.primary) ?? columns[0];
  const subtitle = columns.filter((c) => c.mobile === 'subtitle');
  const end = columns.filter((c) => c.mobile === 'end');
  const meta = columns.filter((c) => c !== primary && !c.mobile);

  const clickable = Boolean(rowHref || onRowOpen);
  function onRowClick(event, row) {
    if (!clickable) return;
    if (event.target.closest('a, button, input, label, select, textarea, [role="button"]')) return;
    if (onRowOpen) onRowOpen(row);
    else router.push(rowHref(row));
  }

  return (
    <div className={className}>
      {/* Phones and tablets: cards */}
      <ul aria-label={caption} className={cn('lg:hidden', bare ? 'divide-y divide-border' : 'flex flex-col gap-2')}>
        {rows.map((row) => {
          const key = rowKey(row);
          const title = primary.cell(row);
          return (
            <li key={key} className={cn('relative p-4', bare ? 'sm:px-5' : 'rounded-lg border border-border bg-surface shadow-card')}>
              <div className="flex items-start gap-3">
                {selectable && (
                  <Checkbox aria-label="Select row" checked={Boolean(selected?.has(key))} onChange={() => toggle(key)} className="relative z-10 -my-2.5 -ml-2.5" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-body font-semibold text-fg">
                    {onRowOpen ? (
                      <button type="button" onClick={() => onRowOpen(row)} className="text-left after:absolute after:inset-0 after:rounded-lg">
                        {title}
                      </button>
                    ) : rowHref ? (
                      <Link href={rowHref(row)} className="after:absolute after:inset-0 after:rounded-lg">
                        {title}
                      </Link>
                    ) : (
                      title
                    )}
                  </div>
                  {subtitle.map((c) => (
                    <div key={c.key} className="mt-0.5 text-meta text-muted">
                      {c.cell(row)}
                    </div>
                  ))}
                </div>
                {end.length > 0 && (
                  <div className="flex flex-col items-end gap-1 text-right text-body">
                    {end.map((c) => (
                      <div key={c.key}>{c.cell(row)}</div>
                    ))}
                  </div>
                )}
                {clickable && <ChevronRight aria-hidden className="mt-0.5 size-4 shrink-0 text-subtle" />}
              </div>
              {meta.length > 0 && (
                <dl className={cn('mt-3 grid gap-x-4 gap-y-2 border-t border-border pt-3 text-body sm:grid-cols-3', cardColumns === 3 ? 'grid-cols-3' : 'grid-cols-2')}>
                  {meta.map((c) => (
                    <div key={c.key} className="relative min-w-0">
                      <dt className="text-meta text-muted">{c.header}</dt>
                      <dd className="mt-0.5 truncate text-fg">{c.cell(row)}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </li>
          );
        })}
      </ul>

      {/* Desktop: table */}
      <div className={cn('relative hidden overflow-x-auto lg:block', !bare && 'rounded-lg border border-border bg-surface shadow-card')}>
        <table className="w-full text-body" style={{ minWidth }}>
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b border-border text-left text-meta text-muted">
              {selectable && (
                <th scope="col" className="w-12 px-3 py-2">
                  <Checkbox aria-label="Select all rows" checked={allSelected} indeterminate={someSelected && !allSelected} onChange={toggleAll} />
                </th>
              )}
              {columns.map((c) => (
                <th key={c.key} scope="col" className={cn('whitespace-nowrap px-3 py-3.5 font-semibold first:pl-5 last:pr-5', c.align === 'right' && 'text-right', c.className)}>
                  {c.header}
                </th>
              ))}
              {clickable && <td className="w-10" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((row) => {
              const key = rowKey(row);
              const isSelected = Boolean(selected?.has(key));
              return (
                <tr
                  key={key}
                  onClick={(e) => onRowClick(e, row)}
                  className={cn('transition-colors', clickable && 'cursor-pointer hover:bg-surface-2/60', isSelected && 'bg-primary-soft/60')}
                >
                  {selectable && (
                    <td className="px-3 py-1">
                      <Checkbox aria-label="Select row" checked={isSelected} onChange={() => toggle(key)} />
                    </td>
                  )}
                  {columns.map((c) => (
                    <td key={c.key} className={cn('px-3 py-3.5 align-middle first:pl-5 last:pr-5', c.align === 'right' && 'text-right tabular-nums', c.className)}>
                      {c === primary && onRowOpen ? (
                        <button type="button" onClick={() => onRowOpen(row)} className="min-h-11 text-left font-semibold text-fg hover:underline">
                          {c.cell(row)}
                        </button>
                      ) : c === primary && rowHref ? (
                        <Link href={rowHref(row)} className="font-semibold text-fg hover:underline">
                          {c.cell(row)}
                        </Link>
                      ) : (
                        c.cell(row)
                      )}
                    </td>
                  ))}
                  {clickable && (
                    <td aria-hidden className="w-10 pr-4">
                      <ChevronRight className="ml-auto size-4 text-subtle" />
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function TableSkeleton({ className }) {
  return (
    <div role="status" aria-label="Loading" className={cn('flex flex-col gap-2 rounded-lg border border-border bg-surface p-4', className)}>
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="flex items-center gap-4 py-1.5">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-4 flex-1" />
          <Skeleton className="hidden h-4 w-24 sm:block" />
          <Skeleton className="h-6 w-20 rounded-full" />
        </div>
      ))}
    </div>
  );
}

/** Two-line cell: a main value and a muted detail under it. */
export function Stacked({ main, detail, mono = false }) {
  return (
    <span className="flex min-w-0 flex-col">
      <span className={cn('truncate text-fg', mono && 'font-mono text-meta')}>{main}</span>
      {detail && <span className="truncate text-meta text-muted">{detail}</span>}
    </span>
  );
}
