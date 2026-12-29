import { Check, X } from 'lucide-react';

import { cn } from '@/lib/cn';

const MARKERS = {
  done: 'size-7 bg-success text-surface sm:size-9',
  current: 'size-10 bg-primary text-primary-fg outline-2 outline-offset-3 outline-primary sm:size-[50px] sm:outline-offset-4',
  upcoming: 'size-7 bg-surface-2 text-muted sm:size-9',
  stopped: 'size-7 bg-danger text-danger-fg sm:size-9',
};
const STATE_TEXT = { done: 'done', current: 'current stage', upcoming: 'not reached yet', stopped: 'stopped here' };

/** Where the line between two markers starts and ends: just clear of each marker. */
const lineStart = (state) => (state === 'current' ? 'left-[calc(50%+28px)] sm:left-[calc(50%+37px)]' : 'left-[calc(50%+18px)] sm:left-[calc(50%+24px)]');
const lineEnd = (state) => (state === 'current' ? 'right-[calc(-50%+28px)] sm:right-[calc(-50%+37px)]' : 'right-[calc(-50%+18px)] sm:right-[calc(-50%+24px)]');

const detailTone = (state) => (state === 'stopped' ? 'text-danger' : 'text-warning');

/**
 * Horizontal progress through fixed stages (client admin review, ADR 0016): green ticks for
 * finished stages, a yellow marker for the current one with a fine ring that expands and
 * fades over two seconds (motion-safe only), grey for the rest.
 *
 * On phones every marker still fits on one row; the names would not, so only the stage the
 * order is at is written out below, with the one that follows. For a history of events use
 * the vertical <Timeline>.
 *
 * @param {{ label: string, items: Array<{ label: string, icon: React.ComponentType,
 *   state: 'done' | 'current' | 'upcoming' | 'stopped', detail?: React.ReactNode, meta?: React.ReactNode }> }} props
 */
export function ProgressSteps({ label, items, className }) {
  const found = items.findIndex((i) => i.state === 'current' || i.state === 'stopped');
  const at = found === -1 ? items.length - 1 : found;
  const here = items[at];
  const next = items[at + 1];

  return (
    <div className={className}>
      <ol aria-label={label} className="flex">
        {items.map((item, i) => {
          const Icon = item.state === 'done' ? Check : item.state === 'stopped' ? X : item.icon;
          const following = items[i + 1];
          const current = item.state === 'current';
          return (
            <li key={item.label} aria-current={current ? 'step' : undefined} className="relative flex min-w-0 flex-1 flex-col items-center text-center sm:px-1.5">
              {following && (
                <span
                  aria-hidden
                  className={cn(
                    'absolute top-[28px] h-[3px] rounded-full sm:top-[37px]',
                    lineStart(item.state),
                    lineEnd(following.state),
                    following.state === 'upcoming' ? 'bg-surface-3' : following.state === 'stopped' ? 'bg-danger' : 'bg-success',
                  )}
                />
              )}
              <span aria-hidden className="relative grid h-[59px] place-items-center sm:h-[77px]">
                {current && <span className="absolute size-[50px] rounded-full border-2 border-primary opacity-0 motion-safe:animate-step-ring sm:size-[62px]" />}
                <span className={cn('relative grid place-items-center rounded-full', MARKERS[item.state])}>
                  <Icon className={current ? 'size-5 sm:size-6' : 'size-4 sm:size-[18px]'} strokeWidth={item.state === 'done' ? 2.6 : 1.85} />
                </span>
              </span>
              <span className="sr-only sm:not-sr-only sm:flex sm:flex-col">
                <span className={cn('block', current ? 'text-h5 text-fg' : 'text-body font-semibold', item.state === 'upcoming' ? 'text-muted' : 'text-fg')}>
                  {item.label}
                  <span className="sr-only">, {STATE_TEXT[item.state]}</span>
                </span>
                {item.detail && <span className={cn('mt-0.5 block text-meta font-semibold', detailTone(item.state))}>{item.detail}</span>}
                {item.meta && <span className="mt-0.5 block text-meta text-muted">{item.meta}</span>}
              </span>
            </li>
          );
        })}
      </ol>

      {/* Phones: the names are in the list above for screen readers, so this copy is visual only. */}
      <div aria-hidden className="mt-2 flex items-start justify-between gap-4 px-4 sm:hidden">
        <div className="min-w-0">
          <p className="text-h5 text-fg">{here.label}</p>
          {here.detail && <p className={cn('mt-0.5 text-meta font-semibold', detailTone(here.state))}>{here.detail}</p>}
          {here.meta && <p className="mt-0.5 text-meta text-muted">{here.meta}</p>}
        </div>
        {next && (
          <div className="max-w-[45%] shrink-0 text-right">
            <p className="text-meta text-muted">Next</p>
            <p className="text-body font-semibold text-muted">{next.label}</p>
          </div>
        )}
      </div>
    </div>
  );
}
