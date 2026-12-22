'use client';

import { useLayoutEffect, useSyncExternalStore } from 'react';

import { SIDEBAR_STORAGE_KEY } from './constants';

/**
 * Collapsed or expanded desktop sidebar, saved per device in localStorage and mirrored as
 * data-sidebar="collapsed" on <html>. Everything visible is styled from that attribute in
 * CSS (see globals.css: --sidebar-w and the `rail:` / `sidebar-collapsed:` variants), so
 * the first paint is already right. This store is for behaviour only (aria-expanded,
 * tooltips), which may update after hydration.
 */

const listeners = new Set();

function readSaved() {
  try {
    return localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'collapsed';
  } catch {
    return false;
  }
}

function apply(collapsed) {
  const root = document.documentElement;
  if (collapsed) root.setAttribute('data-sidebar', 'collapsed');
  else root.removeAttribute('data-sidebar');
  listeners.forEach((listener) => listener());
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const getSnapshot = () => document.documentElement.getAttribute('data-sidebar') === 'collapsed';
const getServerSnapshot = () => false;

export function setSidebarCollapsed(collapsed) {
  try {
    if (collapsed) localStorage.setItem(SIDEBAR_STORAGE_KEY, 'collapsed');
    else localStorage.removeItem(SIDEBAR_STORAGE_KEY);
  } catch {
    // Private mode: the choice lasts for this page only.
  }
  apply(collapsed);
}

/** @returns {{ collapsed: boolean, toggle: () => void }} */
export function useSidebar() {
  const collapsed = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return { collapsed, toggle: () => setSidebarCollapsed(!collapsed) };
}

/**
 * Mounted once in the admin shell. Re-applies the saved state after hydration (React's
 * dev Strict Mode remount clears attributes the inline script set on <html>) and follows
 * changes made in other tabs.
 */
export function SidebarSync() {
  useLayoutEffect(() => {
    apply(readSaved());
    const onStorage = (event) => {
      if (event.key === SIDEBAR_STORAGE_KEY || event.key === null) apply(readSaved());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  return null;
}
