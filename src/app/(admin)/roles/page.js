import { AdminPage } from '@/components/layout/AdminShell';
import { RolesView } from '@/features/roles/RolesView';

export const metadata = { title: 'Roles & permissions' };

export default function Page() {
  return (
    <AdminPage permission="roles:VIEW">
      <RolesView />
    </AdminPage>
  );
}
