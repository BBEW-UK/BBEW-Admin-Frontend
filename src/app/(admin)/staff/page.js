import { AdminPage } from '@/components/layout/AdminShell';
import { StaffView } from '@/features/staff/StaffView';

export const metadata = { title: 'Staff' };

export default function Page() {
  return (
    <AdminPage permission="staff:VIEW">
      <StaffView />
    </AdminPage>
  );
}
