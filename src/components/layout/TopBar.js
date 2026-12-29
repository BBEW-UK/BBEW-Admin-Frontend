'use client';

import { ChevronRight, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { usePathname } from 'next/navigation';

import { cn } from '@/lib/cn';
import { useSidebar } from '@/lib/sidebar/sidebar';

import { ThemeToggle } from '../ui/ThemeToggle';

import { SearchTrigger } from './CommandPalette';
import { findNavItem } from './nav';
import { NotificationBell } from './NotificationBell';
import { UserMenu } from './UserMenu';

/**
 * Desktop top bar (lg and up), from the Stitch designs (screen 16): sidebar toggle,
 * breadcrumb, the page search, the theme toggle, notifications and the account menu.
 * Sticky, 80px, white like the cards (client review, ADR 0016).
 * Below lg, MobileChrome's top bar takes its place.
 */
export function TopBar({ onOpenSearch }) {
  const pathname = usePathname();
  const current = findNavItem(pathname);

  return (
    <header
      className="sticky top-0 z-30 hidden items-center gap-6 border-b border-border bg-surface/95 px-8 backdrop-blur-md lg:flex"
      style={{ height: 'var(--desktop-topbar-h)' }}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <SidebarToggle className="-ml-3" />
        <nav aria-label="Breadcrumb" className="min-w-0">
          <ol className="flex items-center gap-2 text-body">
            <li className="hidden text-muted 2xl:block">Administration</li>
            {current && (
              <>
                <li aria-hidden className="hidden text-subtle 2xl:block">
                  <ChevronRight className="size-4" />
                </li>
                <li aria-current="page" className="truncate font-semibold text-fg">
                  {current.label}
                </li>
              </>
            )}
          </ol>
        </nav>
      </div>
      <SearchTrigger onOpen={onOpenSearch} className="max-w-xs xl:max-w-md 2xl:max-w-lg" />
      <div className="flex flex-1 items-center justify-end gap-1">
        <ThemeToggle />
        <NotificationBell />
        <UserMenu compact />
      </div>
    </header>
  );
}

/**
 * Collapses the sidebar to its icon rail and back. The icon follows data-sidebar on <html>
 * in CSS, so it is right before hydration; the label and aria-expanded follow the store.
 */
function SidebarToggle({ className }) {
  const { collapsed, toggle } = useSidebar();
  const label = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
  return (
    <button
      type="button"
      onClick={toggle}
      aria-controls="desktop-sidebar"
      aria-expanded={!collapsed}
      aria-label={label}
      title={label}
      className={cn(
        'grid size-11 shrink-0 place-items-center rounded-nav text-muted transition-[color,background-color,transform] hover:bg-surface-2 hover:text-fg active:scale-[0.96] motion-reduce:transform-none',
        className,
      )}
    >
      <PanelLeftClose aria-hidden className="size-5 sidebar-collapsed:hidden" strokeWidth={1.85} />
      <PanelLeftOpen aria-hidden className="hidden size-5 sidebar-collapsed:block" strokeWidth={1.85} />
    </button>
  );
}
