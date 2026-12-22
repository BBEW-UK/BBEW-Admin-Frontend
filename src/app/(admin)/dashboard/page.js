import { AdminPage } from '@/components/layout/AdminShell';
import { DashboardView } from '@/features/dashboard/DashboardView';

export const metadata = { title: 'Dashboard' };

export default function Page() {
  return (
    <AdminPage>
      <DashboardView />
    </AdminPage>
  );
}
