'use client';

import { useLayoutEffect, useSyncExternalStore } from 'react';

import { THEME_COLORS, THEME_PREFERENCES, THEME_STORAGE_KEY } from './constants';

/**
 * Light / dark / system theme.
 *
 * - The preference lives in localStorage (per device, no account setting yet).
 * - The resolved theme is the `data-theme` attribute on <html>. The inline script in
 *   app/layout.js sets it before first paint; this module keeps it in sync afterwards
 *   (OS changes while on 'system', other tabs, and the React dev remount).
 * - Components read it with useTheme(); CSS reads it with [data-theme='dark'] or the
 *   `dark:` variant.
 *
 * See docs/design-system.md#themes.
 */

const DARK_QUERY = '(prefers-color-scheme: dark)';
const SERVER_STATE = Object.freeze({ preference: 'system', resolved: 'light' });

let state = null;
const listeners = new Set();

function readPreference() {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY);
    return THEME_PREFERENCES.includes(value) ? value : 'system';
  } catch {
    return 'system';
  }
}

function systemTheme() {
  return window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light';
}

function compute() {
  const preference = readPreference();
  return { preference, resolved: preference === 'system' ? systemTheme() : preference };
}

function applyToDocument(resolved) {
  const root = document.documentElement;
  if (root.getAttribute('data-theme') !== resolved) root.setAttribute('data-theme', resolved);
  let meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.setAttribute('name', 'theme-color');
    document.head.appendChild(meta);
  }
  meta.setAttribute('content', THEME_COLORS[resolved]);
}

/** Re-read the preference, update <html>, and notify subscribers if anything changed. */
function refresh() {
  const next = compute();
  applyToDocument(next.resolved);
  if (!state || next.preference !== state.preference || next.resolved !== state.resolved) {
    state = next;
    listeners.forEach((listener) => listener());
  }
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  if (!state) state = compute();
  return state;
}

function getServerSnapshot() {
  return SERVER_STATE;
}

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Where a theme switch was triggered from, for the reveal animation: the pointer
 * position for clicks, the element's centre for keyboard activation.
 */
export function revealOrigin(event) {
  if (event && event.clientX > 0 && event.clientY > 0) return { x: event.clientX, y: event.clientY };
  const rect = event?.currentTarget?.getBoundingClientRect?.();
  if (!rect) return null;
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

/**
 * Change the theme preference. With an `origin`, and where the View Transitions API is
 * available and reduced motion is off, the new theme is revealed as a circle growing
 * from that point. Otherwise it switches instantly.
 *
 * @param {'light' | 'dark' | 'system'} preference
 * @param {{ origin?: { x: number, y: number } | null }} [options]
 */
export function setTheme(preference, { origin = null } = {}) {
  if (!THEME_PREFERENCES.includes(preference)) return;

  const commit = () => {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, preference);
    } catch {
      // Storage unavailable: the theme still applies for this page view.
    }
    refresh();
  };

  const from = document.documentElement.getAttribute('data-theme');
  const to = preference === 'system' ? systemTheme() : preference;
  const canAnimate = origin && from !== to && typeof document.startViewTransition === 'function' && !prefersReducedMotion();

  if (!canAnimate) {
    commit();
    return;
  }

  const root = document.documentElement;
  const { x, y } = origin;
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));

  root.classList.add('theme-switching');
  const transition = document.startViewTransition(commit);
  transition.ready
    .then(() => {
      root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 480, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', pseudoElement: '::view-transition-new(root)' },
      );
    })
    .catch(() => {});
  transition.finished.finally(() => root.classList.remove('theme-switching'));
}

/**
 * Current theme. Before hydration this is the server value ({ system, light }); the
 * real value arrives on the next render. Anything visible before that should be styled
 * from [data-theme] in CSS instead (as ThemeToggle's icon is).
 *
 * @returns {{ preference: 'light' | 'dark' | 'system', resolved: 'light' | 'dark', setTheme: typeof setTheme }}
 */
export function useTheme() {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return { ...theme, setTheme };
}

/**
 * Mounted once in app/providers.js. Re-applies the theme after hydration (React's dev
 * Strict Mode remount clears attributes the inline script set on <html>) and follows
 * OS changes and other tabs.
 */
export function ThemeSync() {
  useLayoutEffect(() => {
    refresh();
    const media = window.matchMedia(DARK_QUERY);
    const onStorage = (event) => {
      if (event.key === THEME_STORAGE_KEY || event.key === null) refresh();
    };
    media.addEventListener('change', refresh);
    window.addEventListener('storage', onStorage);
    return () => {
      media.removeEventListener('change', refresh);
      window.removeEventListener('storage', onStorage);
    };
  }, []);
  return null;
}
