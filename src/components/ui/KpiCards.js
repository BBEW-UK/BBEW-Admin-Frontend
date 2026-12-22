'use client';

import { ArrowUpRight, ChevronDown } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { useId, useLayoutEffect, useState } from 'react';

import { ApiNotAvailableError } from '@/lib/api/errors';
import { cn } from '@/lib/cn';
import { ease, spring } from '@/lib/motion';

import { Badge } from './Badge';
import { NumberCounter } from './NumberCounter';
import { ErrorState, Skeleton } from './States';

/**
 * The row of figures at the top of a screen (the Stitch designs' KPI cards).
 *
 * Each card reads its figure from `data` with `value(data)`:
 * - `data === undefined` (first load): skeletons.
 * - `data === null`, an ApiNotAvailableError, or `value(data) === null`: "—" with
 *   "Not available yet" (or the card's `unavailable` text). Used where the API has no
 *   such figure yet, or no totals at all. `data === null` also adds a one-line note
 *   under the row saying the totals need an API change.
 * - A number (or decimal string with `format`) counts up with NumberCounter; any other
 *   string is shown as it is.
 *
 * A card with `onSelect` is a button: a toggle when it also has `selected` (e.g. applies
 * the matching list filter), otherwise a shortcut; with `href` it is a link. Both show an arrow, as in the
 * designs. With `initialCount`, the cards after it sit behind a "Show all figures" toggle.
 *
 * @typedef {{
 *   id: string,
 *   label: string,
 *   value: (data: any) => number | string | null | undefined,
 *   format?: (n: number) => string,
 *   caption?: (data: any) => import('react').ReactNode,
 *   captionTone?: 'muted' | 'success' | 'warning' | 'danger',
 *   badge?: (data: any) => { text: string, tone?: string } | null,
 *   tone?: 'default' | 'accent' | 'signature',
 *   onSelect?: () => void,
 *   selected?: boolean,
 *   href?: string,
 *   unavailable?: string,
 * }} KpiCardConfig
 *
 * @param {{
 *   label: string,
 *   cards: KpiCardConfig[],
 *   data: any,
 *   error?: unknown,
 *   onRetry?: () => void,
 *   columns?: 4 | 6,
 *   initialCount?: number,
 *   className?: string,
 * }} props
 */
export function KpiGrid({ label, cards, data, error, onRetry, columns = 4, initialCount, className }) {
  const [expanded, setExpanded] = useState(false);
  const moreId = useId();
  // Collapse again when the route is hidden (Activity), like other transient UI.
  useLayoutEffect(() => () => setExpanded(false), []);

  const notAvailable = error instanceof ApiNotAvailableError;
  if (error && !notAvailable) {
    return <ErrorState error={error} onRetry={onRetry} className={cn('mb-5', className)} />;
  }

  const source = notAvailable ? null : data;
  const split = initialCount && initialCount < cards.length ? initialCount : cards.length;
  const first = cards.slice(0, split);
  const rest = cards.slice(split);
  const grid = cn('grid gap-3 sm:gap-4', GRID[columns]);

  return (
    <section aria-label={label} className={cn('mb-5 lg:mb-6', className)}>
      <ul className={grid}>
        {first.map((card, i) => (
          <KpiItem key={card.id} card={card} data={source} index={i} />
        ))}
      </ul>
      {rest.length > 0 && (
        <>
          <AnimatePresence initial={false}>
            {expanded && (
              <motion.div
                key="more"
                id={moreId}
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1, transitionEnd: { overflow: 'visible' } }}
                exit={{ height: 0, opacity: 0, overflow: 'hidden' }}
                transition={spring.layout}
                style={{ overflow: 'hidden' }}
              >
                <ul className={cn(grid, 'pt-3 sm:pt-4')}>
                  {rest.map((card, i) => (
                    <KpiItem key={card.id} card={card} data={source} index={i} />
                  ))}
                </ul>
              </motion.div>
            )}
          </AnimatePresence>
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={expanded ? moreId : undefined}
            onClick={() => setExpanded((v) => !v)}
            className="mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-caption font-medium text-muted transition-[color,transform] hover:text-fg active:scale-[0.96] motion-reduce:transform-none"
          >
            {expanded ? 'Show fewer figures' : `Show all ${cards.length} figures`}
            <motion.span animate={{ rotate: expanded ? 180 : 0 }} transition={spring.snappy} className="inline-flex">
              <ChevronDown aria-hidden className="size-4" />
            </motion.span>
          </button>
        </>
      )}
      {source === null && !notAvailable && (
        <p className="mt-2 text-meta text-subtle sm:text-caption">These totals need a summary endpoint in the BBEW API; everything else on this screen is live.</p>
      )}
    </section>
  );
}

const GRID = {
  4: 'grid-cols-2 lg:grid-cols-4',
  6: 'grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6',
};

function KpiItem({ card, data, index }) {
  return (
    <motion.li
      className="min-w-0"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: ease.out, delay: Math.min(index, 8) * 0.03 }}
    >
      <KpiCard card={card} data={data} />
    </motion.li>
  );
}

const TONES = {
  default: 'border-border bg-surface',
  accent: 'border-primary-border bg-primary-soft',
  // Rendered with data-theme="dark", so the tokens inside give light text on black.
  signature: 'border-border bg-sidebar',
};

const CAPTION_TONES = {
  muted: 'text-muted',
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger',
};

/** One figure. Exported for one-off use (e.g. the dashboard's period panel). */
export function KpiCard({ card, data }) {
  const { label, tone = 'default', onSelect, href, selected } = card;
  const loading = data === undefined;
  const raw = data == null ? null : card.value(data);
  const unavailable = !loading && (raw === null || raw === undefined);
  const interactive = Boolean(onSelect || href);

  const body = (
    <>
      <span className="flex items-start justify-between gap-2">
        <span className="min-w-0 text-body font-medium text-fg">{label}</span>
        {interactive && (
          <ArrowUpRight
            aria-hidden
            className={cn(
              'mt-0.5 size-4 shrink-0 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 motion-reduce:transform-none',
              tone === 'signature' ? 'text-primary' : 'text-muted',
            )}
          />
        )}
      </span>
      <span className="mt-2 block font-numeric text-h3 font-medium leading-tight tabular-nums text-fg">
        {loading ? (
          <Skeleton className="h-7 w-20" />
        ) : unavailable ? (
          <span className="text-subtle">—</span>
        ) : typeof raw === 'number' || card.format ? (
          <NumberCounter value={raw} format={card.format} />
        ) : (
          <span className="block truncate">{raw}</span>
        )}
      </span>
      {!loading && !unavailable && card.badge?.(data) && <CardBadge badge={card.badge(data)} />}
      {loading ? (
        <Skeleton className="mt-2 h-3.5 w-3/4" />
      ) : unavailable ? (
        <span className="mt-1 block text-meta text-subtle sm:text-caption">{card.unavailable ?? 'Not available yet'}</span>
      ) : (
        card.caption && (
          <span className={cn('mt-1 block text-meta sm:text-body', CAPTION_TONES[card.captionTone ?? 'muted'])}>
            {card.caption(data)}
          </span>
        )
      )}
    </>
  );

  const className = cn(
    'group flex h-full w-full flex-col rounded-lg border p-3 text-left shadow-card sm:p-4',
    TONES[tone],
    interactive &&
      'transition-[transform,border-color] duration-200 hover:-translate-y-0.5 hover:border-border-strong active:scale-[0.98] motion-reduce:transform-none',
    selected && 'border-fg hover:border-fg',
  );
  const themeProps = tone === 'signature' ? { 'data-theme': 'dark' } : {};

  if (href) {
    return (
      <Link href={href} className={className} {...themeProps}>
        {body}
      </Link>
    );
  }
  if (onSelect) {
    return (
      <button
        type="button"
        aria-pressed={selected === undefined ? undefined : Boolean(selected)}
        onClick={onSelect} className={className} {...themeProps}>
        {body}
      </button>
    );
  }
  return (
    <div className={className} {...themeProps}>
      {body}
    </div>
  );
}

function CardBadge({ badge }) {
  const { text, tone = 'neutral' } = typeof badge === 'string' ? { text: badge } : badge;
  return (
    <span className="mt-2 block">
      <Badge tone={tone}>{text}</Badge>
    </span>
  );
}
