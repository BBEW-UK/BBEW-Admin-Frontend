'use client';

import { ShieldOff } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

import { useAuth } from '@/lib/auth/AuthProvider';

import { EmptyState, Skeleton } from '../ui/States';
import { MockDataStrip } from './Brand';
import { CommandPalette, useCommandShortcut } from './CommandPalette';
import { SidebarSync } from '@/lib/sidebar/sidebar';

import { MobileChrome } from './MobileChrome';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';

/**
 * Authenticated layout. Mobile first: top bar + bottom nav + drawer below lg; the black
 * sidebar and a sticky top bar from lg up (Stitch screen 16).
 *
 * The layout always renders {children}. The session guard lives in each page
 * (<AdminPage>), not here: with cacheComponents, Next.js validates instant navigation
 * per segment, and a layout that withholds {children} (or bails out above them) stops
 * the pages from being validated. See docs/architecture.md#authentication.
 *
 * This is a UX guard only. The API enforces authentication and (from Phase 1b)
 * permissions on every request.
 */
export function AdminShell({ children }) {
  const [searchOpen, setSearchOpen] = useState(false);
  const openSearch = useCallback(() => setSearchOpen(true), []);
  const closeSearch = useCallback(() => setSearchOpen(false), []);
  useCommandShortcut(openSearch);

  return (
    <div className="min-h-dvh">
      <SidebarSync />
      <Sidebar />
      <MobileChrome onOpenSearch={openSearch} />
      <main className="pb-safe-nav transition-[padding] duration-200 ease-out motion-reduce:transition-none lg:pl-[var(--sidebar-w)]">
        <TopBar onOpenSearch={openSearch} />
        {/* Sticks just under the mobile top bar, or under the desktop top bar from lg. */}
        <MockDataStrip className="sticky top-[var(--topbar-h)] z-20 lg:top-[var(--desktop-topbar-h)]" />
        <div className="mx-auto w-full max-w-6xl px-4 pt-5 sm:px-6 lg:px-8 lg:pt-8">{children}</div>
      </main>
      <CommandPalette open={searchOpen} onClose={closeSearch} />
    </div>
  );
}

/**
 * Wrap every authenticated page's content in this (see the page.js files under
 * src/app/(admin)).
 * Shows a skeleton until the browser has confirmed the session (on the server and
 * while loading), then the page; sends signed-out users to /login?next=<path>.
 * `permission` (e.g. 'staff:VIEW') shows a "no access" state to users without it.
 * That is UX only: the API refuses the data anyway.
 */
export function AdminPage({ permission, children }) {
  const { status, can } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    }
  }, [status, pathname, router]);

  if (status !== 'authenticated') return <PageSkeleton />;
  if (!can(permission)) {
    return (
      <EmptyState
        icon={ShieldOff}
        title="You don't have access to this page"
        description="Your roles don't include it. Ask an owner to grant you a role that does."
      />
    );
  }
  return children;
}

function PageSkeleton() {
  return (
    <div role="status" aria-label="Loading">
      <Skeleton className="mb-2 h-8 w-48" />
      <Skeleton className="mb-6 h-4 w-72 max-w-full" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      <Skeleton className="mt-6 h-64" />
    </div>
  );
}
