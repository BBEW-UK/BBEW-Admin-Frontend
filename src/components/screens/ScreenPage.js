import { Suspense } from 'react';

import { AdminPage } from '@/components/layout/AdminShell';
import { ListSkeleton } from '@/components/ui/States';

/**
 * Page wrapper for screens that read search params (`?tab=`, `?id=`): the admin session
 * guard plus the Suspense boundary Cache Components needs around them.
 * @param {{ permission?: string, children: React.ReactNode }} props
 */
export function ScreenPage({ permission, children }) {
  return (
    <AdminPage permission={permission}>
      <Suspense fallback={<ListSkeleton rows={6} />}>{children}</Suspense>
    </AdminPage>
  );
}
