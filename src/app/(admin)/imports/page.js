import { AdminPage } from '@/components/layout/AdminShell';
import { ImportsView } from '@/features/imports/ImportsView';

export const metadata = { title: 'Imports' };

export default function Page() {
  return (
    <AdminPage permission="catalogue:VIEW">
      <ImportsView />
    </AdminPage>
  );
}
