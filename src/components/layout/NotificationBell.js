'use client';

import { Bell } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { useResource } from '@/lib/hooks/useResource';
import { supportService } from '@/lib/services/support';

/**
 * Top-bar bell: opens the notifications screen, with a yellow dot while something is
 * unread. The count refreshes on navigation. Without a notifications API (live mode) the
 * bell shows no dot.
 */
export function NotificationBell() {
  const pathname = usePathname();
  const { data } = useResource(() => supportService.notifications(), [pathname]);
  const unread = data?.filter((n) => !n.read).length ?? 0;
  const label = unread ? `Notifications, ${unread} unread` : 'Notifications';
  return (
    <Link
      href="/support/notifications"
      aria-label={label}
      title={label}
      className="relative grid size-11 shrink-0 place-items-center rounded-full text-fg transition-colors hover:bg-surface-2 active:bg-surface-2"
    >
      <Bell aria-hidden className="size-5" strokeWidth={1.85} />
      {unread > 0 && <span aria-hidden className="absolute top-2 right-2 size-2.5 rounded-full border-2 border-surface bg-primary" />}
    </Link>
  );
}
