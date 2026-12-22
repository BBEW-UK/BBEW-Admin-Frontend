'use client';

import { useId } from 'react';

import { cn } from '@/lib/cn';
import { revealOrigin, useTheme } from '@/lib/theme/theme';

/** Sun rays: 8 strokes from r = 7.5 to r = 9.5 around the centre (12, 12). */
const RAYS = Array.from({ length: 8 }, (_, i) => {
  const a = (i * Math.PI) / 4;
  const p = (r) => [12 + r * Math.cos(a), 12 + r * Math.sin(a)].map((n) => Math.round(n * 100) / 100);
  const [x1, y1] = p(7.5);
  const [x2, y2] = p(9.5);
  return { x1, y1, x2, y2 };
});

/**
 * Light ⇄ dark toggle with a morphing sun/moon icon.
 *
 * - The icon is one SVG: the core circle grows into the moon, a masked "bite" slides in
 *   to make the crescent, and the rays rotate away. The morph is CSS keyed on
 *   [data-theme] (globals.css), so it is correct before React hydrates.
 * - Clicking switches to the opposite of what is showing and saves it as an explicit
 *   choice. "Follow the device" lives in Settings → Appearance.
 * - The new theme is revealed as a circle from the button (View Transitions), or
 *   instantly with reduced motion.
 * - Toggle-button semantics: aria-pressed means "dark theme is on".
 */
export function ThemeToggle({ className }) {
  const { resolved, setTheme } = useTheme();
  const maskId = `theme-bite-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const isDark = resolved === 'dark';

  return (
    <button
      type="button"
      aria-label="Dark theme"
      aria-pressed={isDark}
      title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      onClick={(event) => setTheme(isDark ? 'light' : 'dark', { origin: revealOrigin(event) })}
      className={cn(
        'grid size-11 shrink-0 place-items-center rounded-md text-fg hover:bg-surface-2',
        'transition-[transform,background-color] duration-100 ease-out active:scale-[0.92]',
        className,
      )}
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        className="size-[22px] overflow-visible"
      >
        <mask id={maskId}>
          <rect width="24" height="24" fill="white" />
          <circle className="theme-icon-bite" cx="17.5" cy="6.5" r="6.5" fill="black" />
        </mask>
        <circle className="theme-icon-core" cx="12" cy="12" r="8.5" fill="currentColor" stroke="none" mask={`url(#${maskId})`} />
        <g className="theme-icon-rays">
          {RAYS.map((ray, i) => (
            <line key={i} {...ray} />
          ))}
        </g>
      </svg>
    </button>
  );
}
