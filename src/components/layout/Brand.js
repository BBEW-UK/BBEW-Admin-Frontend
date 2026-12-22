import { FlaskConical } from 'lucide-react';

import { cn } from '@/lib/cn';
import { IS_MOCK } from '@/lib/config';

/**
 * Wordmark from the Stitch designs: a yellow "B" tile with "BBEW / Administration".
 * Text colours come from tokens, so it works on the light top bar and inside the
 * always-dark sidebar. Placeholder until the BBEW logo files are supplied.
 */
export function Brand({ compact = false, textClassName }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-nav bg-primary font-display text-body font-medium text-primary-fg">
        B
      </span>
      {!compact && (
        <span className={cn('flex min-w-0 flex-col', textClassName)}>
          <span className="font-display text-body leading-none font-medium tracking-tight text-fg">BBEW</span>
          <span className="mt-1 text-meta leading-none font-medium tracking-wider whitespace-nowrap text-muted uppercase">
            Administration
          </span>
        </span>
      )}
    </span>
  );
}

/**
 * Thin full-width notice shown on every screen while NEXT_PUBLIC_API_MODE=mock, so
 * nobody mistakes sample data for live data. Renders nothing in live mode.
 */
export function MockDataStrip({ className }) {
  if (!IS_MOCK) return null;
  return (
    <div
      className={cn(
        'flex h-8 items-center justify-center gap-2 border-b border-warning/30 bg-warning-soft px-4 text-meta text-warning',
        className,
      )}
    >
      <FlaskConical aria-hidden className="size-3.5 shrink-0" strokeWidth={2.4} />
      <p className="truncate">
        <span className="font-medium">Mock data</span>
        <span className="sm:hidden"> · sample data only</span>
        <span className="hidden sm:inline"> · sign-in and all data are simulated in this browser. Nothing is sent to the BBEW API.</span>
      </p>
    </div>
  );
}
