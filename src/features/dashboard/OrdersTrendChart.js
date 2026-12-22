'use client';

import { motion, useReducedMotion } from 'motion/react';
import { useId, useState } from 'react';

import { cn } from '@/lib/cn';

/**
 * 14-day orders-per-day column chart. Single series, so no legend (the card title says
 * what is plotted). Columns ≤ 24px wide with a 4px rounded top and square base, a 1px
 * hairline baseline, selective labels (peak and latest only), and a hover/focus tooltip
 * whose hit target is the whole column slot. A visually hidden table carries every
 * value for screen readers.
 *
 * @param {{ values: number[], endLabel?: string }} props  values: oldest → newest
 */
export function OrdersTrendChart({ values, endLabel = 'Today' }) {
  const reduceMotion = useReducedMotion();
  const [active, setActive] = useState(null);
  const tableId = useId();
  const max = Math.max(...values, 1);
  const peakIndex = values.indexOf(Math.max(...values));
  const lastIndex = values.length - 1;
  const dayLabel = (i) => (i === lastIndex ? endLabel : `${lastIndex - i} days ago`);

  return (
    <figure className="flex flex-col gap-3">
      <div className="relative h-40" aria-describedby={tableId}>
        <div className="absolute inset-0 flex items-end" style={{ gap: 2 }}>
          {values.map((value, i) => {
            const isLabelled = i === peakIndex || i === lastIndex;
            const isActive = active === i;
            return (
              <button
                key={i}
                type="button"
                aria-label={`${dayLabel(i)}: ${value} orders`}
                onPointerEnter={() => setActive(i)}
                onPointerLeave={() => setActive(null)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                className="group relative flex h-full flex-1 flex-col items-center justify-end outline-offset-0"
              >
                {(isLabelled || isActive) && (
                  <span
                    className={cn(
                      'mb-1 rounded px-1 text-meta tabular-nums',
                      isActive ? 'bg-fg text-bg' : 'text-muted',
                    )}
                  >
                    {value}
                  </span>
                )}
                <motion.span
                  aria-hidden
                  initial={reduceMotion ? false : { scaleY: 0 }}
                  animate={{ scaleY: 1 }}
                  transition={{ delay: reduceMotion ? 0 : i * 0.03, type: 'spring', stiffness: 260, damping: 26 }}
                  style={{
                    height: `${(value / max) * 78}%`,
                    originY: 1,
                    borderRadius: '4px 4px 0 0',
                  }}
                  className={cn(
                    'block w-full max-w-6 transition-opacity',
                    'bg-chart-1',
                    active !== null && !isActive && 'opacity-45',
                  )}
                />
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex justify-between border-t border-border pt-2 text-meta text-muted">
        <span>{values.length} days ago</span>
        <span>{endLabel}</span>
      </div>
      <table id={tableId} className="sr-only">
        <caption>Orders per day, last {values.length} days</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">Orders</th>
          </tr>
        </thead>
        <tbody>
          {values.map((v, i) => (
            <tr key={i}>
              <td>{dayLabel(i)}</td>
              <td>{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
