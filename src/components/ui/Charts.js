'use client';

import { motion, useReducedMotion } from 'motion/react';
import { useId, useLayoutEffect, useRef, useState } from 'react';

import { cn } from '@/lib/cn';
import { formatInteger } from '@/lib/format';
import { ease } from '@/lib/motion';

/** A round step (1, 2, 2.5 or 5 × a power of ten) that covers `span` in about four intervals. */
function niceStep(span, whole) {
  const rough = span / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((v) => v >= rough);
  return whole ? Math.max(1, Math.ceil(step)) : step;
}

/** Axis ticks from at or below the lowest value (or zero) to at or above the highest. */
function axisTicks(values) {
  const high = Math.max(...values, 0);
  const low = Math.min(...values, 0);
  const step = niceStep(high - low || 4, values.every(Number.isInteger));
  const first = Math.floor(low / step);
  const last = Math.max(Math.ceil(high / step), first + 1);
  return Array.from({ length: last - first + 1 }, (_, k) => (first + k) * step);
}

/** A smooth line through the points that never overshoots them (monotone cubic). */
function smoothPath(points) {
  const n = points.length;
  if (n < 3) return points.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join('');
  const slopes = points.slice(1).map(([x, y], i) => (y - points[i][1]) / (x - points[i][0]));
  const tangents = points.map((_, i) => {
    if (i === 0) return slopes[0];
    if (i === n - 1) return slopes[n - 2];
    const [a, b] = [slopes[i - 1], slopes[i]];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return points.reduce((path, [x, y], i) => {
    if (i === 0) return `M${x} ${y}`;
    const [px, py] = points[i - 1];
    const third = (x - px) / 3;
    return `${path}C${px + third} ${py + tangents[i - 1] * third} ${x - third} ${y - tangents[i] * third} ${x} ${y}`;
  }, '');
}

/** Which points get a date under the axis: about `count` of them, always with the last. */
function labelledIndexes(length, count) {
  const step = Math.max(1, Math.ceil(length / count));
  const picked = Array.from({ length }, (_, i) => i).filter((i) => i % step === 0 && length - 1 - i >= step * 0.6);
  return new Set([...picked, length - 1]);
}

/**
 * Single-series chart over time or categories (admin review, ADR 0016): value axis with
 * dashed gridlines, dates under it, and a dark tooltip with the exact figure and date.
 * Hovering or focusing a point previews it; selecting it keeps it, and its column turns
 * yellow. `type="line"` draws a blue line over a flat tint (the project has no gradients).
 *
 * The chart is one tab stop: arrow keys, Home and End move between points. A visually
 * hidden table carries every value. One series, so no legend: the panel title says what is
 * plotted. Values may be negative (refunds above sales); they hang below the zero line.
 *
 * Each point has a `label` (its date or category) and a `value` that only positions it.
 * Money passes `display`, the already formatted decimal string people read.
 *
 * @param {{ points: Array<{ label: string, value: number, display?: string }>,
 *   type?: 'column' | 'line', format?: (n: number) => string, axisFormat?: (n: number) => string,
 *   caption: string, height?: string }} props
 */
export function SeriesChart({ points, type = 'column', format = formatInteger, axisFormat = format, caption, height = 'h-52' }) {
  const reduceMotion = useReducedMotion();
  const [hovered, setHovered] = useState(null);
  const [selected, setSelected] = useState(null);
  const plotRef = useRef(null);
  const tableId = useId();
  // Selection is transient: it clears when the route is hidden (Activity).
  useLayoutEffect(
    () => () => {
      setHovered(null);
      setSelected(null);
    },
    [],
  );

  const count = points.length;
  const values = points.map((p) => p.value);
  const ticks = axisTicks(values);
  const [low, high] = [ticks[0], ticks.at(-1)];
  const y = (value) => ((value - low) / (high - low)) * 100;
  const x = (i) => ((i + 0.5) / count) * 100;
  const line = type === 'line';
  const few = count <= 8;
  const phoneLabels = labelledIndexes(count, 3);
  const wideLabels = labelledIndexes(count, 6);
  const text = (p) => p.display ?? format(p.value);
  const activeIndex = hovered ?? selected;
  const active = activeIndex !== null && activeIndex < count ? points[activeIndex] : null;
  const tabStop = selected !== null && selected < count ? selected : count - 1;

  function onKeyDown(event) {
    const from = hovered ?? tabStop;
    const to = { ArrowRight: from + 1, ArrowLeft: from - 1, Home: 0, End: count - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    plotRef.current?.querySelector(`[data-point="${Math.min(Math.max(to, 0), count - 1)}"]`)?.focus();
  }

  const path = line ? smoothPath(points.map((p, i) => [x(i), 100 - y(p.value)])) : '';

  return (
    <figure className="flex min-w-0 flex-col">
      <div className="flex gap-2 pt-3">
        {/* The value axis sizes itself: the widest label is laid out, the rest sit on their lines. */}
        <div aria-hidden className={cn('relative shrink-0 text-right text-meta tabular-nums text-muted', height)}>
          {ticks.map((t) => (
            <span key={t} className="block h-0 overflow-hidden whitespace-nowrap">
              {axisFormat(t)}
            </span>
          ))}
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 translate-y-1/2 whitespace-nowrap" style={{ bottom: `${y(t)}%` }}>
              {axisFormat(t)}
            </span>
          ))}
        </div>

        <div className="min-w-0 flex-1">
          <div ref={plotRef} role="group" aria-label={caption} aria-describedby={tableId} onKeyDown={onKeyDown} className={cn('relative', height)}>
            {ticks.map((t) => (
              <span
                key={t}
                aria-hidden
                className={cn('absolute inset-x-0 border-t', t === 0 ? 'border-border-strong' : 'border-dashed border-border')}
                style={{ bottom: `${y(t)}%` }}
              />
            ))}

            {line && (
              <motion.svg
                aria-hidden
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="absolute inset-0 size-full overflow-visible"
                initial={reduceMotion ? false : { clipPath: 'inset(-10% 100% -10% -2%)' }}
                animate={{ clipPath: 'inset(-10% -2% -10% -2%)' }}
                transition={{ duration: 0.7, ease: ease.out }}
              >
                <path d={`${path}L${x(count - 1)} ${100 - y(0)}L${x(0)} ${100 - y(0)}Z`} className="fill-chart-1/12" />
                <path d={path} fill="none" vectorEffect="non-scaling-stroke" className="stroke-chart-1" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
              </motion.svg>
            )}
            {line && active && (
              <>
                <span aria-hidden className="absolute bottom-0 border-l-2 border-dashed border-chart-1/60" style={{ left: `calc(${x(activeIndex)}% - 1px)`, height: `${y(active.value)}%` }} />
                <span
                  aria-hidden
                  className="absolute z-10 size-4 -translate-x-1/2 translate-y-1/2 rounded-full border-3 border-surface bg-chart-1 outline-2 outline-chart-1"
                  style={{ left: `${x(activeIndex)}%`, bottom: `${y(active.value)}%` }}
                />
              </>
            )}

            <div className="absolute inset-0 flex">
              {points.map((point, i) => (
                <button
                  key={`${point.label}-${i}`}
                  type="button"
                  data-point={i}
                  tabIndex={i === tabStop ? 0 : -1}
                  aria-label={`${point.label}: ${text(point)}`}
                  aria-pressed={selected === i}
                  onClick={() => setSelected((s) => (s === i ? null : i))}
                  onPointerEnter={(e) => e.pointerType === 'mouse' && setHovered(i)}
                  onPointerLeave={() => setHovered(null)}
                  onFocus={(e) => e.currentTarget.matches(':focus-visible') && setHovered(i)}
                  onBlur={() => setHovered(null)}
                  className="relative h-full min-w-0 flex-1 rounded-sm -outline-offset-2"
                >
                  {!line && (
                    <motion.span
                      aria-hidden
                      initial={reduceMotion ? false : { scaleY: 0 }}
                      animate={{ scaleY: 1 }}
                      transition={{ delay: reduceMotion ? 0 : Math.min(i, 20) * 0.02, type: 'spring', stiffness: 260, damping: 28 }}
                      style={{
                        bottom: `${y(Math.min(point.value, 0))}%`,
                        height: point.value ? `max(${Math.abs(y(point.value) - y(0))}%, 2px)` : 0,
                        originY: point.value < 0 ? 0 : 1,
                      }}
                      className={cn(
                        'absolute inset-x-[16%] mx-auto max-w-10 rounded-[4px] transition-colors',
                        activeIndex === i ? 'bg-primary' : 'bg-chart-1',
                      )}
                    />
                  )}
                </button>
              ))}
            </div>

            {active && (
              // Always dark, in both themes. Shifting by its own share of the width keeps it inside the chart.
              <div
                aria-hidden
                data-theme="dark"
                className="pointer-events-none absolute z-20"
                style={{ left: `${x(activeIndex)}%`, bottom: `min(calc(${y(Math.max(active.value, 0))}% + 14px), calc(100% - 24px))` }}
              >
                <span className="absolute bottom-0 left-0 size-2.5 -translate-x-1/2 translate-y-1/3 rotate-45 bg-sidebar" />
                <span
                  className="relative flex w-max items-baseline gap-2.5 rounded-sm bg-sidebar px-3 py-1.5 text-meta text-fg shadow-pop"
                  style={{ transform: `translateX(-${x(activeIndex)}%)` }}
                >
                  <span className="text-muted">{active.label}</span>
                  <span className="font-semibold tabular-nums">{text(active)}</span>
                </span>
              </div>
            )}
          </div>

          <div aria-hidden className={cn('mt-2 text-meta text-muted', few ? 'flex' : 'relative h-5')}>
            {few
              ? points.map((p, i) => (
                  <span key={i} className="min-w-0 flex-1 truncate px-0.5 text-center">
                    {p.label}
                  </span>
                ))
              : points.map((p, i) =>
                  phoneLabels.has(i) || wideLabels.has(i) ? (
                    <span
                      key={i}
                      className={cn('absolute whitespace-nowrap', !phoneLabels.has(i) ? 'hidden sm:block' : !wideLabels.has(i) && 'sm:hidden')}
                      style={{ left: `${x(i)}%`, transform: `translateX(-${x(i)}%)` }}
                    >
                      {p.label}
                    </span>
                  ) : null,
                )}
          </div>
        </div>
      </div>

      {/* The wrapper hides it: a table ignores the 1px height of `sr-only` and would stretch the page. */}
      <div className="sr-only">
        <table id={tableId}>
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
                <td>{text(p)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}

/** A tiny trend line for a KPI card. Decorative: the card's figures say the same. */
export function Sparkline({ values, className }) {
  const max = Math.max(...values);
  const min = Math.min(...values);
  const points = values.map((v, i) => [(i / (values.length - 1)) * 76 + 2, 30 - ((v - min) / (max - min || 1)) * 26]);
  const [endX, endY] = points.at(-1);
  return (
    <svg aria-hidden viewBox="0 0 82 34" className={cn('h-8 w-20 text-chart-1', className)}>
      <path d={points.map(([px, py], i) => `${i ? 'L' : 'M'}${px} ${py}`).join('')} fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={endX} cy={endY} r={3.5} fill="currentColor" />
    </svg>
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
            <span className="min-w-0 truncate font-semibold text-fg">{item.label}</span>
            <span className="flex shrink-0 items-baseline tabular-nums text-fg">
              <span className="font-display text-amount">{item.display ?? format(item.value)}</span>
              {item.caption && <span className="ml-3 min-w-11 text-right text-meta text-muted">{item.caption}</span>}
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
