'use client';

import { ChevronDown, LogOut, Settings } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { useAuth } from '@/lib/auth/AuthProvider';
import { cn } from '@/lib/cn';
import { initials } from '@/lib/format';
import { spring } from '@/lib/motion';

/** Avatar button with a small menu: settings and sign out. */
export function UserMenu({ placement = 'bottom', compact = false }) {
  const { user, logout } = useAuth();
  const { toast } = useToast();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const menuId = useId();
  const rootRef = useRef(null);

  // Transient menu: reset when the route is hidden by Activity.
  useLayoutEffect(() => () => setOpen(false), []);

  useEffect(() => {
    if (!open) return undefined;
    function onPointerDown(e) {
      if (!rootRef.current?.contains(e.target)) setOpen(false);
    }
    function onKey(e) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  async function signOut() {
    setSigningOut(true);
    try {
      await logout();
    } catch {
      // The session is cleared locally either way.
    }
    toast({ title: 'Signed out', tone: 'success' });
    router.replace('/login');
  }

  if (!user) return null;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`Account menu for ${user.firstName} ${user.lastName}`}
        className={cn(
          'flex items-center gap-3 rounded-md text-left transition-colors hover:bg-surface-2',
          compact ? 'p-1' : 'w-full p-2',
        )}
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary font-sans text-meta font-semibold text-primary-fg">
          {initials(user.firstName, user.lastName)}
        </span>
        {!compact && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-body font-semibold text-fg">
                {user.firstName} {user.lastName}
              </span>
              <span className="block truncate text-meta text-muted">{user.email}</span>
            </span>
            <motion.span animate={{ rotate: open ? 180 : 0 }} transition={spring.snappy}>
              <ChevronDown aria-hidden className="size-4 text-muted" />
            </motion.span>
          </>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            id={menuId}
            initial={{ opacity: 0, y: placement === 'top' ? 6 : -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: placement === 'top' ? 6 : -6, scale: 0.97 }}
            transition={spring.snappy}
            className={cn(
              'absolute z-40 w-56 rounded-lg border border-border bg-surface p-1.5 shadow-pop',
              placement === 'top' ? 'bottom-full left-0 mb-2' : 'top-full right-0 mt-2',
            )}
          >
            <Link
              href="/settings"
              onNavigate={() => setOpen(false)}
              className="flex h-10 items-center gap-2.5 rounded-md px-2.5 text-body text-fg hover:bg-surface-2"
            >
              <Settings aria-hidden className="size-4 text-muted" />
              Settings
            </Link>
            <button
              type="button"
              onClick={signOut}
              disabled={signingOut}
              className="flex h-10 w-full items-center gap-2.5 rounded-md px-2.5 text-body text-danger hover:bg-danger-soft disabled:opacity-60"
            >
              <LogOut aria-hidden className="size-4" />
              {signingOut ? 'Signing out…' : 'Sign out'}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
