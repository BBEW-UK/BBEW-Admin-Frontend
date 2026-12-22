'use client';

import { CornerDownLeft, Search } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useState, useSyncExternalStore } from 'react';

import { cn } from '@/lib/cn';

import { Dialog } from '../ui/Dialog';
import { useNavGroups } from './nav';

const noopSubscribe = () => () => {};

/**
 * Shortcut label. "Ctrl K" on the server and during hydration; "⌘K" on Apple devices
 * once the browser is known.
 */
function useShortcutLabel() {
  return useSyncExternalStore(
    noopSubscribe,
    () => (/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K'),
    () => 'Ctrl K',
  );
}

/** Opens the palette with Ctrl+K / ⌘K from anywhere in the admin pages. */
export function useCommandShortcut(onOpen) {
  useEffect(() => {
    function onKeyDown(event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        onOpen();
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onOpen]);
}

/** The search field in the desktop top bar. It opens the palette. */
export function SearchTrigger({ onOpen, className }) {
  const shortcut = useShortcutLabel();
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-keyshortcuts="Control+K Meta+K"
      className={cn(
        'flex h-10 w-full items-center gap-2.5 rounded-md border border-border bg-surface-2 pr-2.5 pl-3 text-left text-caption text-muted transition-colors hover:border-border-strong',
        className,
      )}
    >
      <Search aria-hidden className="size-4 shrink-0" />
      <span className="min-w-0 flex-1 truncate">Go to a page…</span>
      <kbd className="shrink-0 rounded-sm border border-border bg-surface px-1.5 py-0.5 font-sans text-meta text-muted">
        {shortcut}
      </kbd>
    </button>
  );
}

/**
 * Quick navigation (Stitch screen 20, navigation part only): filter the admin pages by
 * name and jump to one. Enter opens the first match. Record search arrives with the
 * backend search endpoints.
 */
export function CommandPalette({ open, onClose }) {
  const router = useRouter();
  const inputId = useId();
  const [query, setQuery] = useState('');

  // Start empty every time it opens.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setQuery('');
  }

  const navGroups = useNavGroups();
  const needle = query.trim().toLowerCase();
  const groups = navGroups.map((group) => ({
    ...group,
    items: group.items.filter(
      (item) => !needle || item.label.toLowerCase().includes(needle) || group.label.toLowerCase().includes(needle),
    ),
  })).filter((group) => group.items.length > 0);
  const first = groups[0]?.items[0];

  function onSubmit(event) {
    event.preventDefault();
    if (!first) return;
    onClose();
    router.push(first.href);
  }

  return (
    <Dialog open={open} onClose={onClose} title="Go to">
      <form onSubmit={onSubmit} role="search">
        <label htmlFor={inputId} className="sr-only">
          Page name
        </label>
        <div className="relative">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-[18px] -translate-y-1/2 text-subtle" />
          <input
            id={inputId}
            data-autofocus
            type="search"
            autoComplete="off"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search pages"
            className="h-11 w-full rounded-md border border-border-strong bg-surface pr-3 pl-10 text-body text-fg outline-none transition-colors placeholder:text-subtle focus:border-focus focus:ring-3 focus:ring-focus/25"
          />
        </div>
      </form>

      <div className="mt-3 mb-2 flex flex-col gap-3" aria-live="polite">
        {groups.length === 0 && <p className="px-1 py-6 text-center text-caption text-muted">No page matches “{query}”.</p>}
        {groups.map((group) => (
          <div key={group.id}>
            <p className="px-1 pb-1 text-meta font-medium tracking-wider text-subtle uppercase">{group.label}</p>
            <ul className="flex flex-col">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isFirst = item === first && needle;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onNavigate={onClose}
                      className={cn(
                        'flex h-11 items-center gap-3 rounded-md px-2.5 text-body text-fg hover:bg-surface-2',
                        isFirst && 'bg-primary-soft',
                      )}
                    >
                      <Icon aria-hidden className="size-[18px] shrink-0 text-muted" />
                      <span className="min-w-0 flex-1 truncate">{item.label}</span>
                      {isFirst && <CornerDownLeft aria-label="Press Enter to open" className="size-4 text-muted" />}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </Dialog>
  );
}
