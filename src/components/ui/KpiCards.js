'use client';

import { ArrowUpRight, ChevronDown } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { useId, useLayoutEffect, useState } from 'react';

import { ApiNotAvailableError } from '@/lib/api/errors';
import { cn } from '@/lib/cn';
import { formatInteger, formatIntegerShort, formatMoney, formatMoneyShort } from '@/lib/format';
import { ease, spring } from '@/lib/motion';

import { Badge } from './Badge';
import { Sparkline } from './Charts';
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
 *   string is shown as it is. Large figures are shortened ("£12.3K", "1.2M") so they never
 *   overflow the card; the exact figure is the tooltip.
 *
 * A card with `onSelect` is a button: a toggle when it also has `selected` (e.g. applies
 * the matching list filter), otherwise a shortcut; with `href` it is a link. Both show an arrow, as in the
 * designs. A selected card turns pale blue. With `initialCount`, the cards after it sit behind a "Show all figures" toggle.
 *
 * @typedef {{
 *   id: string,
 *   label: string,
 *   value: (data: any) => number | string | null | undefined,
 *   format?: (n: number) => string,
 *   caption?: (data: any) => import('react').ReactNode,
 *   captionTone?: 'muted' | 'success' | 'warning' | 'danger',
 *   badge?: (data: any) => { text: string, tone?: string } | null,
 *   tone?: 'default' | 'highlight',   (highlight: solid yellow, for the one lead figure)
 *   icon?: React.ComponentType,       (top right instead of the arrow; the tile of a compact card)
 *   iconTone?: 'neutral' | 'info' | 'warning' | 'danger',   (compact cards)
 *   spark?: (data: any) => number[] | null,  (small trend line)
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
 *   columns?: 2 | 4 | 5 | 6,   (2: two across beside a wide card from xl, three from sm below)
 *   large?: boolean,   (bigger figures, for a short row of counts)
 *   compact?: boolean,   (one-line cards: icon tile, label and caption, figure on the right)
 *   initialCount?: number,
 *   flush?: boolean,   (no bottom margin: the parent spaces it, e.g. inside a grid)
 *   className?: string,
 * }} props
 */
export function KpiGrid({ label, cards, data, error, onRetry, columns = 4, compact = false, large = false, initialCount, flush = false, className }) {
  const [expanded, setExpanded] = useState(false);
  const moreId = useId();
  // Collapse again when the route is hidden (Activity), like other transient UI.
  useLayoutEffect(() => () => setExpanded(false), []);

  const notAvailable = error instanceof ApiNotAvailableError;
  if (error && !notAvailable) {
    return <ErrorState error={error} onRetry={onRetry} className={cn(!flush && 'mb-5', className)} />;
  }

  const source = notAvailable ? null : data;
  const split = initialCount && initialCount < cards.length ? initialCount : cards.length;
  const first = cards.slice(0, split);
  const rest = cards.slice(split);
  const grid = cn('grid gap-3 sm:gap-4', compact ? 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4' : GRID[columns]);

  return (
    <section aria-label={label} className={cn(!flush && 'mb-5 lg:mb-6', className)}>
      <ul className={grid}>
        {first.map((card, i) => (
          <KpiItem key={card.id} card={card} data={source} index={i} compact={compact} large={large} columns={columns} />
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
                    <KpiItem key={card.id} card={card} data={source} index={i} compact={compact} large={large} columns={columns} />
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
            className="mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-caption font-semibold text-muted transition-[color,transform] hover:text-fg active:scale-[0.96] motion-reduce:transform-none"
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
  // Beside a wide card from xl (the dashboard); three across from sm below that.
  2: 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-2',
  4: 'grid-cols-2 lg:grid-cols-4',
  5: 'grid-cols-2 lg:grid-cols-3 xl:grid-cols-5',
  6: 'grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6',
};

// Five and six across make narrower cards; these keep their figures as large as in a row of four.
const FIGURE = {
  5: 'text-kpi xl:text-kpi-5',
  6: 'text-kpi 2xl:text-kpi-6',
};

function KpiItem({ card, data, index, compact, large, columns }) {
  return (
    <motion.li
      className="min-w-0"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: ease.out, delay: Math.min(index, 8) * 0.03 }}
    >
      <KpiCard card={card} data={data} compact={compact} large={large} columns={columns} />
    </motion.li>
  );
}

const TONES = {
  default: 'border-border bg-surface',
  highlight: 'border-primary bg-primary text-primary-fg',
};

/** Soft icon tiles (compact cards, the dashboard's work queues). */
export const TILE_TONES = {
  neutral: 'bg-surface-2 text-fg',
  info: 'bg-info-soft text-info',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
};

const CAPTION_TONES = {
  muted: 'text-muted',
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger',
};

/** Whole amounts and counts are shortened in cards; other formats are the card's own. */
const shortFormat = (format) => (!format || format === formatInteger ? formatIntegerShort : format === formatMoney ? formatMoneyShort : format);

/** One figure. Exported for one-off use (e.g. a record's own figures). */
export function KpiCard({ card, data, compact = false, large = false, columns = 4 }) {
  const { label, tone = 'default', onSelect, href, selected, icon: Icon } = card;
  const loading = data === undefined;
  const raw = data == null ? null : card.value(data);
  const unavailable = !loading && (raw === null || raw === undefined);
  const ready = !loading && !unavailable;
  const longText = typeof raw === 'string' && !card.format && raw.length > 7; // a name, not a figure: keep it readable
  const interactive = Boolean(onSelect || href);
  const highlight = tone === 'highlight';
  const chosen = Boolean(selected) && !highlight;
  const spark = ready ? card.spark?.(data) : null;
  const quiet = highlight ? 'text-primary-fg' : 'text-subtle';

  const figure = loading ? (
    <Skeleton className="h-8 w-20" />
  ) : unavailable ? (
    <span className={quiet}>—</span>
  ) : typeof raw === 'number' || card.format ? (
    <span title={(card.format ?? formatInteger)(raw)}>
      <NumberCounter value={raw} format={shortFormat(card.format)} />
    </span>
  ) : (
    <span className="block truncate" title={raw}>{raw}</span>
  );

  const caption = loading ? (
    <Skeleton className="mt-2 h-3.5 w-3/4" />
  ) : unavailable ? (
    <span className={cn('mt-1 block text-meta', quiet)}>{card.unavailable ?? 'Not available yet'}</span>
  ) : (
    card.caption && (
      <span className={cn('mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-meta', highlight ? 'text-primary-fg' : CAPTION_TONES[card.captionTone ?? 'muted'])}>
        {card.caption && <span className={cn(card.captionTone && card.captionTone !== 'muted' && 'font-semibold')}>{card.caption(data)}</span>}
      </span>
    )
  );

  const body = compact ? (
    <span className="flex w-full items-center gap-2 @min-[16.5rem]:gap-3">
      {Icon && (
        <span className={cn('hidden size-10 shrink-0 place-items-center rounded-md @min-[13.5rem]:grid @min-[16.5rem]:size-11', TILE_TONES[card.iconTone ?? 'neutral'])}>
          <Icon aria-hidden className="size-5" strokeWidth={1.85} />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-body font-semibold text-fg">{label}</span>
        {caption}
      </span>
      <span className={cn('shrink-0 font-display text-kpi-compact tabular-nums', chosen ? 'text-info' : 'text-fg')}>{figure}</span>
    </span>
  ) : (
    <>
      {highlight && <HighlightArcs />}
      <span className="relative flex items-start justify-between gap-2">
        <span className={cn('min-w-0 text-body font-semibold', highlight ? 'text-primary-fg' : 'text-fg')}>{label}</span>
        {(Icon || interactive) && (
          <CardIcon
            icon={Icon ?? ArrowUpRight}
            className={cn(
              !Icon && 'transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 motion-reduce:transform-none',
              highlight ? 'text-primary-fg' : chosen ? 'text-info' : 'text-muted',
            )}
          />
        )}
      </span>
      {/* text-kpi scales with the card (an @container), so a row of equal cards shares one size. */}
      <span className="relative mt-1.5 flex items-end justify-between gap-2">
        <span className={cn('min-w-0 font-display tabular-nums', large ? 'text-kpi-lg' : longText ? 'text-kpi' : (FIGURE[columns] ?? 'text-kpi'), highlight ? 'text-primary-fg' : chosen ? 'text-info' : 'text-fg')}>{figure}</span>
        {spark?.length > 2 && <Sparkline values={spark} className="mb-1 hidden shrink-0 @min-[13rem]:block" />}
      </span>
      {ready && card.badge?.(data) && <CardBadge badge={card.badge(data)} />}
      <span className="relative block">{caption}</span>
    </>
  );

  const className = cn(
    'group @container relative flex h-full w-full overflow-hidden rounded-lg border p-3 text-left shadow-card sm:p-4',
    !compact && 'flex-col',
    chosen ? 'border-info/40 bg-info-soft' : (TONES[tone] ?? TONES.default),
    interactive &&
      'transition-[transform,background-color,border-color] duration-200 hover:-translate-y-0.5 active:scale-[0.98] motion-reduce:transform-none',
    interactive && !highlight && !chosen && 'hover:border-border-strong',
  );

  if (href) {
    return (
      <Link href={href} className={className}>
        {body}
      </Link>
    );
  }
  if (onSelect) {
    return (
      <button type="button" aria-pressed={selected === undefined ? undefined : Boolean(selected)} onClick={onSelect} className={className}>
        {body}
      </button>
    );
  }
  return <div className={className}>{body}</div>;
}

function CardIcon({ icon: Icon, className }) {
  return <Icon aria-hidden className={cn('mt-0.5 size-[18px] shrink-0', className)} strokeWidth={1.85} />;
}

/** The logo's curves in the corner of the yellow card (hidden when the card is narrow). */
function HighlightArcs() {
  return (
    <svg aria-hidden viewBox="0 0 64 48" className="absolute right-0 bottom-0 hidden h-12 w-16 @min-[15rem]:block" fill="none" stroke="currentColor" strokeWidth={4}>
      <path d="M2 48C2 21 20 2 46 2H64M12 48C12 27 26 12 47 12H64M22 48C22 33 32 22 48 22H64" />
    </svg>
  );
}

function CardBadge({ badge }) {
  const { text, tone = 'neutral' } = typeof badge === 'string' ? { text: badge } : badge;
  return (
    <span className="mt-2 block">
      <Badge tone={tone} wrap>
        {text}
      </Badge>
    </span>
  );
}
