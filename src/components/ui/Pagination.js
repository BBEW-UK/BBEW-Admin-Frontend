'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';

import { cn } from '@/lib/cn';
import { formatInteger } from '@/lib/format';

import { Spinner } from './Spinner';

/** Page numbers to show: all up to seven, otherwise the ends and the current neighbours. */
function pageItems(page, count) {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1);
  const middle = page <= 4 ? [2, 3, 4, 5] : page >= count - 3 ? [count - 4, count - 3, count - 2, count - 1] : [page - 1, page, page + 1];
  return [1, ...(middle[0] > 2 ? ['before'] : []), ...middle, ...(middle.at(-1) < count - 1 ? ['after'] : []), count];
}

const BOX = 'grid size-11 place-items-center rounded-md border text-meta font-semibold tabular-nums transition-[background-color,border-color,transform] active:scale-[0.96] motion-reduce:transform-none sm:size-10';

/**
 * "Showing 1–10 of 30" and numbered pages under a list. Phones get the arrows and
 * "Page 2 of 5" instead of the numbers. Hidden numbers when everything fits on one page.
 *
 * Spread the result of `usePages` (whole lists) or `useCursorPages` (cursor lists) into it.
 * When the total is unknown (`more`), the count reads "of 25+" and Next loads further.
 *
 * @param {{ page: number, pageCount: number, from: number, to: number, total: number, more?: boolean,
 *   loading?: boolean, error?: string | null, onPage: (page: number) => void, label: string,
 *   controls?: string }} props  controls: id of the list, scrolled back to its top on a change
 */
export function Pagination({ page, pageCount, from, to, total, more = false, loading = false, error, onPage, label, controls, className }) {
  if (!total) return null;
  const go = (next) => {
    onPage(next);
    const list = controls && document.getElementById(controls);
    if (list && list.getBoundingClientRect().top < 0) list.scrollIntoView({ block: 'start' });
  };
  const count = `${formatInteger(total)}${more ? '+' : ''}`;
  return (
    <div className={cn('mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3', className)}>
      <p aria-live="polite" className="flex items-center gap-2 text-meta text-muted tabular-nums">
        Showing {formatInteger(from)}–{formatInteger(to)} of {count}
        {loading && <Spinner className="size-4" />}
      </p>
      {(pageCount > 1 || more) && (
        <nav aria-label={`${label} pages`} className="ml-auto flex items-center gap-1.5">
          <Arrow icon={ChevronLeft} label="Previous page" disabled={page <= 1} onClick={() => go(page - 1)} />
          <span className="px-2 text-meta text-fg tabular-nums sm:hidden">
            Page {page} of {pageCount}
            {more && '+'}
          </span>
          <ul className="hidden items-center gap-1.5 sm:flex">
            {pageItems(page, pageCount).map((item) => (
              <li key={item}>
                {typeof item === 'string' ? (
                  <span aria-hidden className="grid w-6 place-items-center text-muted">
                    …
                  </span>
                ) : (
                  <button
                    type="button"
                    aria-label={`Page ${item}`}
                    aria-current={item === page ? 'page' : undefined}
                    onClick={() => go(item)}
                    className={cn(BOX, item === page ? 'border-primary bg-primary text-primary-fg' : 'border-border bg-surface text-fg hover:border-border-strong')}
                  >
                    {item}
                  </button>
                )}
              </li>
            ))}
          </ul>
          <Arrow icon={ChevronRight} label="Next page" disabled={loading || (page >= pageCount && !more)} onClick={() => go(page + 1)} />
        </nav>
      )}
      {error && (
        <p role="alert" className="w-full text-body text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

function Arrow({ icon: Icon, label, disabled, onClick }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(BOX, 'border-border bg-surface text-fg enabled:hover:border-border-strong disabled:cursor-not-allowed disabled:text-subtle disabled:opacity-60 disabled:active:scale-100')}
    >
      <Icon aria-hidden className="size-4" />
    </button>
  );
}
