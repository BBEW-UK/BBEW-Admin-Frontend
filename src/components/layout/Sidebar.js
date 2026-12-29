'use client';

import { LayoutGroup, motion } from 'motion/react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { cn } from '@/lib/cn';
import { spring } from '@/lib/motion';
import { useSidebar } from '@/lib/sidebar/sidebar';

import { Brand } from './Brand';
import { isActive, useNavCounts, useNavGroups } from './nav';
import { UserMenu } from './UserMenu';

/**
 * Desktop navigation (lg and up): the black sidebar from the Stitch designs (screen 16).
 * It is always dark, in both themes: data-theme="dark" makes every token inside it use
 * the dark values, so the nav, the theme toggle and the account menu need no special
 * classes. The yellow active highlight slides between items.
 *
 * Collapsible to a 76px icon rail (screen 18) with the button in the top bar, beside the
 * breadcrumb (the theme toggle is in the top bar too). The
 * collapsed look comes from CSS (`rail:` variants, keyed on data-sidebar on <html>), so
 * it is right before hydration; `collapsed` from the store only adds tooltips.
 */
export function Sidebar() {
  const { collapsed } = useSidebar();
  return (
    <aside
      id="desktop-sidebar"
      data-theme="dark"
      data-rail
      className="fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-border bg-sidebar text-fg transition-[width] duration-200 ease-out motion-reduce:transition-none lg:flex"
      style={{ width: 'var(--sidebar-w)' }}
    >
      <div
        className="flex shrink-0 items-center gap-2 overflow-hidden border-b border-border px-5 rail:justify-center rail:px-0"
        style={{ height: 'var(--desktop-topbar-h)' }}
      >
        <Link
          href="/dashboard"
          className="min-w-0 rounded-nav"
          aria-label="BBEW Administration, dashboard"
          title={collapsed ? 'Dashboard' : undefined}
        >
          <Brand textClassName="rail:hidden" />
        </Link>
      </div>
      <NavList
        id="sidebar"
        rail={collapsed}
        className="scrollbar-none min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-3 py-4 rail:px-0"
      />
      <div className="shrink-0 border-t border-border bg-surface/60 p-3 rail:flex rail:justify-center">
        <div className="rail:hidden">
          <UserMenu placement="top" />
        </div>
        <div className="hidden rail:block">
          <UserMenu placement="top" compact />
        </div>
      </div>
    </aside>
  );
}

/**
 * Shared by the sidebar and the mobile drawer. Both render it inside a
 * data-theme="dark" container, so it is styled for the dark sidebar. Inside the collapsed
 * sidebar (`rail:` variants) it shows icons only; `rail` adds a tooltip to each.
 */
export function NavList({ id, className, onNavigate, rail = false }) {
  const pathname = usePathname();
  const groups = useNavGroups();
  const counts = useNavCounts(pathname);
  return (
    <LayoutGroup id={id}>
      <nav aria-label="Main" className={cn('flex flex-col gap-5 rail:gap-3', className)}>
        {groups.map((group, index) => (
          <div key={group.id} className="flex flex-col gap-1">
            <p className="px-3 pb-1 text-meta font-semibold tracking-wider whitespace-nowrap text-subtle uppercase rail:sr-only">
              {group.label}
            </p>
            {index > 0 && <span aria-hidden className="mx-auto mb-2 hidden h-px w-8 bg-border rail:block" />}
            <Section items={group.items} counts={counts} pathname={pathname} onNavigate={onNavigate} rail={rail} />
          </div>
        ))}
      </nav>
    </LayoutGroup>
  );
}

function Section({ items, counts, pathname, onNavigate, rail }) {
  return (
    <ul className="flex flex-col gap-1">
      {items.map((item) => {
        const active = isActive(pathname, item.href);
        const Icon = item.icon;
        const count = counts[item.href];
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              onNavigate={onNavigate}
              aria-current={active ? 'page' : undefined}
              title={rail ? (count ? `${item.label} (${count})` : item.label) : undefined}
              className={cn(
                'relative flex h-11 items-center gap-3 rounded-nav px-3 text-body font-semibold transition-colors duration-150',
                'rail:mx-auto rail:w-11 rail:justify-center rail:gap-0 rail:px-0',
                active ? 'text-primary-fg' : 'text-fg/85 hover:bg-surface-2 hover:text-fg',
              )}
            >
              {active && (
                <motion.span
                  layoutId="nav-active"
                  transition={spring.snappy}
                  aria-hidden
                  className="absolute inset-0 rounded-nav bg-primary"
                />
              )}
              <Icon aria-hidden className="relative size-[18px] shrink-0" strokeWidth={1.85} />
              <span className="relative min-w-0 flex-1 truncate whitespace-nowrap rail:sr-only">{item.label}</span>
              {count > 0 && (
                <>
                  <span
                    aria-hidden
                    className={cn(
                      'relative grid h-6 min-w-6 place-items-center rounded-sm px-1.5 text-meta tabular-nums rail:hidden',
                      active ? 'bg-primary-fg/10 text-primary-fg' : 'bg-primary-soft text-primary',
                    )}
                  >
                    {count}
                  </span>
                  <span className="sr-only">, {count} waiting</span>
                  <span aria-hidden className="absolute top-1.5 right-1.5 hidden size-2 rounded-full bg-primary rail:block" />
                </>
              )}
              {active && !(count > 0) && <span aria-hidden className="relative size-1.5 shrink-0 rounded-full bg-primary-fg rail:hidden" />}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
