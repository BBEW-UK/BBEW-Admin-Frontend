import { FlaskConical } from 'lucide-react';

import { cn } from '@/lib/cn';
import { IS_MOCK } from '@/lib/config';

// The client's logo (public/logo), as vectors taken from docs/BBEW_Admin_Review.pdf so it is
// sharp at every size and follows the theme. The PNG wordmarks have solid backgrounds.
const MARK =
  'M0 0L34.74 0C44.86 0 53.07 8.21 53.07 18.34C53.07 24.11 50.35 29.54 45.74 33C50.35 36.47 53.07 41.9 53.07 47.67C53.07 57.8 44.86 66.01 34.74 66.01L0 66.01L0 58.67L34.74 58.67C40.81 58.67 45.74 53.75 45.74 47.67C45.74 41.59 40.81 36.67 34.74 36.67L7.24 36.67L7.24 44L34.74 44C36.76 44 38.4 45.65 38.4 47.67C38.4 49.7 36.76 51.34 34.74 51.34L0 51.34L0 14.66L34.74 14.66C36.76 14.66 38.4 16.31 38.4 18.34C38.4 20.36 36.76 22 34.74 22L7.24 22L7.24 29.34L34.74 29.34C40.81 29.34 45.74 24.41 45.74 18.34C45.74 12.26 40.81 7.34 34.74 7.34L0 7.34L0 0Z';
const LETTERS =
  'M64.07 8.25L90.02 8.25C93.72 8.25 97.26 9.72 99.87 12.33C102.49 14.94 103.95 18.48 103.95 22.17C103.95 24.25 103.49 26.3 102.59 28.17C101.7 30.05 100.39 31.7 98.78 33C100.39 34.3 101.7 35.96 102.59 37.83C103.49 39.7 103.95 41.76 103.95 43.83C103.95 47.52 102.49 51.06 99.87 53.68C97.26 56.29 93.72 57.76 90.02 57.76L64.07 57.76L64.07 8.25ZM72.32 16.16L89.17 16.16C90.9 16.16 92.56 16.84 93.78 18.07C95.01 19.3 95.7 20.96 95.7 22.69C95.7 24.42 95.01 26.09 93.78 27.3C92.56 28.53 90.9 29.22 89.17 29.22L72.32 29.22L72.32 16.16ZM72.32 36.78L89.17 36.78C90.9 36.78 92.56 37.47 93.78 38.7C95.01 39.92 95.7 41.59 95.7 43.31C95.7 45.05 95.01 46.71 93.78 47.94C92.56 49.16 90.9 49.85 89.17 49.85L72.32 49.85L72.32 36.78ZM107.85 8.25L133.8 8.25C137.49 8.25 141.03 9.72 143.65 12.33C146.26 14.94 147.73 18.48 147.73 22.17C147.73 24.25 147.26 26.3 146.37 28.17C145.47 30.05 144.17 31.7 142.56 33C144.17 34.3 145.47 35.96 146.37 37.83C147.26 39.7 147.73 41.76 147.73 43.83C147.73 47.52 146.26 51.06 143.65 53.68C141.03 56.29 137.49 57.76 133.8 57.76L107.85 57.76L107.85 8.25ZM116.1 16.16L132.94 16.16C134.67 16.16 136.34 16.84 137.56 18.07C138.78 19.3 139.47 20.96 139.47 22.69C139.47 24.42 138.78 26.09 137.56 27.3C136.34 28.53 134.67 29.22 132.94 29.22L116.1 29.22L116.1 16.16ZM116.1 36.78L132.94 36.78C134.67 36.78 136.34 37.47 137.56 38.7C138.78 39.92 139.47 41.59 139.47 43.31C139.47 45.05 138.78 46.71 137.56 47.94C136.34 49.16 134.67 49.85 132.94 49.85L116.1 49.85L116.1 36.78ZM151.39 8.25L184.39 8.25L184.39 16.16L159.64 16.16L159.64 29.05L184.39 29.05L184.39 36.95L159.64 36.95L159.64 49.85L184.39 49.85L184.39 57.76L151.39 57.76L151.39 8.25ZM188.52 8.25L197.09 8.25L205.94 43.77L215.29 8.25L223.63 8.25L232.98 43.77L241.83 8.25L250.4 8.25L237.11 57.76L228.85 57.76L219.46 22.69L210.06 57.76L201.81 57.76L188.52 8.25Z';

/**
 * The BBEW logo: the B mark and lettering, with "Administration" under it. On dark (the
 * sidebar, the drawer, the dark theme) the mark is yellow and the lettering light; on white
 * the whole logo is black, because yellow is too faint there.
 * `compact` shows the mark only; `textClassName` styles the lettering and the caption
 * (the collapsed sidebar hides them).
 */
export function Brand({ compact = false, caption = true, textClassName }) {
  return (
    <span className="flex min-w-0 flex-col">
      <span className="flex items-center gap-1.5 text-fg">
        <span className="sr-only">BBEW</span>
        <svg aria-hidden viewBox="0 0 53.1 66" className="h-7 w-auto shrink-0 fill-fg lg:h-8 dark:fill-primary">
          <path d={MARK} />
        </svg>
        {!compact && (
          <svg aria-hidden viewBox="64 0 186.5 66" className={cn('h-7 w-auto shrink-0 fill-current lg:h-8', textClassName)}>
            <path d={LETTERS} fillRule="evenodd" />
          </svg>
        )}
      </span>
      {!compact && caption && (
        <span className={cn('mt-1.5 text-meta leading-none font-semibold tracking-[0.14em] whitespace-nowrap text-muted uppercase', textClassName)}>
          Administration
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
        <span className="font-semibold">Mock data</span>
        <span className="sm:hidden"> · sample data only</span>
        <span className="hidden sm:inline"> · sign-in and all data are simulated in this browser. Nothing is sent to the BBEW API.</span>
      </p>
    </div>
  );
}
