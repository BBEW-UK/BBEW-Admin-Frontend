'use client';

import { motion, useReducedMotion } from 'motion/react';
import { useId, useState } from 'react';

import { cn } from '@/lib/cn';
import { formatInteger } from '@/lib/format';

/**
 * Single-series column chart (trends over time). Same spec as the dashboard's orders
 * chart: columns ≤ 24px with a 4px rounded top, a hairline baseline, labels on the peak
 * and the latest column only, a hover/focus tooltip whose hit target is the whole slot,
 * and a visually hidden table with every value. One series, so no legend: the panel
 * title says what is plotted.
 *
 * @param {{ points: Array<{ label: string, value: number }>, format?: (n: number) => string,
 *   caption: string, height?: string }} props
 */
export function ColumnChart({ points, format = formatInteger, caption, height = 'h-44' }) {
  const reduceMotion = useReducedMotion();
  const [active, setActive] = useState(null);
  const tableId = useId();
  const values = points.map((p) => p.value);
  const max = Math.max(...values, 1);
  const peakIndex = values.indexOf(Math.max(...values));
  const lastIndex = points.length - 1;

  return (
    <figure className="flex flex-col gap-2">
      <div className={cn('relative', height)} aria-describedby={tableId}>
        <div className="absolute inset-0 flex items-end" style={{ gap: 2 }}>
          {points.map((point, i) => {
            const isActive = active === i;
            const labelled = i === peakIndex || i === lastIndex || isActive;
            return (
              <button
                key={`${point.label}-${i}`}
                type="button"
                aria-label={`${point.label}: ${format(point.value)}`}
                onPointerEnter={() => setActive(i)}
                onPointerLeave={() => setActive(null)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                className="relative flex h-full min-w-0 flex-1 flex-col items-center justify-end outline-offset-0"
              >
                {labelled && (
                  <span className={cn('mb-1 whitespace-nowrap rounded px-1 text-meta tabular-nums', isActive ? 'bg-fg text-bg' : 'text-muted')}>
                    {isActive ? `${point.label} · ${format(point.value)}` : format(point.value)}
                  </span>
                )}
                <motion.span
                  aria-hidden
                  initial={reduceMotion ? false : { scaleY: 0 }}
                  animate={{ scaleY: 1 }}
                  transition={{ delay: reduceMotion ? 0 : Math.min(i, 20) * 0.025, type: 'spring', stiffness: 260, damping: 26 }}
                  style={{ height: `${Math.max((point.value / max) * 78, point.value > 0 ? 2 : 0)}%`, originY: 1, borderRadius: '4px 4px 0 0' }}
                  className={cn('block w-full max-w-6 bg-chart-1 transition-opacity', active !== null && !isActive && 'opacity-45')}
                />
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex justify-between border-t border-border pt-2 text-meta text-muted">
        <span>{points[0]?.label}</span>
        <span>{points[lastIndex]?.label}</span>
      </div>
      <table id={tableId} className="sr-only">
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Period</th>
            <th scope="col">Value</th>
          </tr>
        </thead>
        <tbody>
          {points.map((p, i) => (
            <tr key={`${p.label}-${i}`}>
              <td>{p.label}</td>
              <td>{format(p.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/**
 * Labelled horizontal bars for shares, distributions and funnels. Every row names its
 * category in text and shows its value, so identity never depends on colour; all bars
 * use the one chart hue. `max` defaults to the largest value (use the total for shares).
 *
 * @param {{ items: Array<{ label: string, value: number, display?: string, caption?: string }>,
 *   max?: number, format?: (n: number) => string, label: string }} props
 */
export function MeterList({ items, max, format = formatInteger, label }) {
  const reduceMotion = useReducedMotion();
  const top = max ?? Math.max(...items.map((i) => i.value), 1);
  return (
    <ul aria-label={label} className="flex flex-col gap-3">
      {items.map((item, i) => (
        <li key={item.label} className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-3 text-body">
            <span className="min-w-0 truncate text-fg">{item.label}</span>
            <span className="shrink-0 tabular-nums text-fg">
              {item.display ?? format(item.value)}
              {item.caption && <span className="ml-1.5 text-muted">{item.caption}</span>}
            </span>
          </div>
          <div aria-hidden className="h-2 overflow-hidden rounded-full bg-surface-2">
            <motion.div
              initial={reduceMotion ? false : { scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ delay: reduceMotion ? 0 : i * 0.05, type: 'spring', stiffness: 200, damping: 28 }}
              style={{ width: `${top ? Math.min((item.value / top) * 100, 100) : 0}%`, originX: 0 }}
              className="h-full rounded-full bg-chart-1"
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
