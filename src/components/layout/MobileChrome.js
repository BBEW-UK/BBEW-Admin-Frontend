'use client';

import { Ellipsis, Search } from 'lucide-react';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

import { cn } from '@/lib/cn';
import { useScrollLock } from '@/lib/hooks/useScrollLock';
import { duration, spring } from '@/lib/motion';

import { MenuMorphIcon } from '../ui/MorphIcon';
import { ThemeToggle } from '../ui/ThemeToggle';
import { Brand } from './Brand';
import { NAV_ITEMS, isActive, useNavCan } from './nav';
import { NotificationBell } from './NotificationBell';
import { NavList } from './Sidebar';
import { UserMenu } from './UserMenu';

/**
 * Mobile-first chrome (below lg): top bar with a morphing menu button, a slide-in
 * drawer with the full navigation (dark, like the desktop sidebar), and a bottom bar
 * for the four most-used screens.
 */
export function MobileChrome({ onOpenSearch }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const pathname = usePathname();

  // Close the drawer whenever the route changes.
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setDrawerOpen(false);
  }

  return (
    <>
      <header
        className="sticky top-0 z-50 flex items-center gap-1 border-b border-border bg-surface px-2 lg:hidden"
        style={{ height: 'var(--topbar-h)', paddingTop: 'env(safe-area-inset-top)' }}
      >
        <button
          type="button"
          onClick={() => setDrawerOpen((o) => !o)}
          aria-label={drawerOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={drawerOpen}
          aria-controls="mobile-drawer"
          className="grid size-11 place-items-center rounded-md text-fg active:bg-surface-2"
        >
          <MenuMorphIcon open={drawerOpen} />
        </button>
        {/* The lettering only fits beside five buttons from about 390px. */}
        <Link href="/dashboard" aria-label="BBEW Administration, dashboard" className="flex h-11 shrink-0 items-center">
          <span className="min-[390px]:hidden">
            <Brand compact />
          </span>
          <span className="hidden min-[390px]:block">
            <Brand caption={false} />
          </span>
        </Link>
        <span className="ml-auto flex items-center min-[430px]:gap-1">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Go to a page"
            className="grid size-11 place-items-center rounded-md text-fg hover:bg-surface-2 active:bg-surface-2"
          >
            <Search aria-hidden className="size-5" />
          </button>
          <ThemeToggle />
          <NotificationBell />
          <UserMenu compact />
        </span>
      </header>

      <Drawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
      <BottomNav onMore={() => setDrawerOpen(true)} moreActive={drawerOpen} />
    </>
  );
}

function Drawer({ open, onClose }) {
  const reduceMotion = useReducedMotion();
  useScrollLock(open);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <motion.div
            aria-hidden
            className="absolute inset-0 bg-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: duration.base }}
            onClick={onClose}
          />
          <motion.div
            id="mobile-drawer"
            data-theme="dark"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation"
            initial={reduceMotion ? { opacity: 0 } : { x: '-100%' }}
            animate={reduceMotion ? { opacity: 1 } : { x: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { x: '-100%' }}
            transition={spring.sheet}
            drag={reduceMotion ? false : 'x'}
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={{ left: 0.5, right: 0 }}
            onDragEnd={(_e, info) => {
              if (info.offset.x < -80 || info.velocity.x < -500) onClose();
            }}
            className="absolute inset-y-0 left-0 flex w-[84vw] max-w-xs flex-col border-r border-border bg-sidebar text-fg shadow-modal"
            style={{ paddingTop: 'calc(var(--topbar-h) + env(safe-area-inset-top))' }}
          >
            <NavList id="drawer" className="flex-1 overflow-y-auto px-3 py-4" onNavigate={onClose} />
            <p className="border-t border-border px-5 py-4 text-meta text-subtle">Swipe left to close</p>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

function BottomNav({ onMore, moreActive }) {
  const pathname = usePathname();
  const can = useNavCan();
  const items = NAV_ITEMS.filter((i) => i.mobile && can(i.permission)).slice(0, 4);
  const onPrimary = items.some((i) => isActive(pathname, i.href));

  return (
    <nav
      data-bottom-nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface lg:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <LayoutGroup id="bottom-nav">
        <ul className="mx-auto grid max-w-md grid-cols-5" style={{ height: 'var(--bottomnav-h)' }}>
          {items.map((item) => (
            <li key={item.href}>
              <BottomItem
                href={item.href}
                label={item.shortLabel ?? item.label}
                icon={item.icon}
                active={!moreActive && isActive(pathname, item.href)}
              />
            </li>
          ))}
          <li>
            <BottomItem label="More" icon={Ellipsis} active={moreActive || !onPrimary} onClick={onMore} />
          </li>
        </ul>
      </LayoutGroup>
    </nav>
  );
}

function BottomItem({ href, label, icon: Icon, active, onClick }) {
  const inner = (
    <>
      <span className="relative grid h-8 w-14 place-items-center">
        {active && (
          <motion.span
            layoutId="bottom-active"
            transition={spring.snappy}
            aria-hidden
            className="absolute inset-0 rounded-full bg-primary"
          />
        )}
        <motion.span
          animate={{ scale: active ? 1.08 : 1, y: active ? -1 : 0 }}
          transition={spring.snappy}
          className="relative"
        >
          <Icon aria-hidden className={cn('size-5', active ? 'text-primary-fg' : 'text-muted')} strokeWidth={active ? 2.2 : 1.85} />
        </motion.span>
      </span>
      <span className={cn('text-meta font-semibold', active ? 'text-fg' : 'text-muted')}>{label}</span>
    </>
  );
  const className = 'flex h-full w-full flex-col items-center justify-center gap-0.5 active:opacity-70';

  if (href) {
    return (
      <Link href={href} aria-current={active ? 'page' : undefined} className={className}>
        {inner}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} aria-expanded={active} className={className}>
      {inner}
    </button>
  );
}
