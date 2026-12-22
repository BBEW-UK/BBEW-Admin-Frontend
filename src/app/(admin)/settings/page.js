import { AdminPage } from '@/components/layout/AdminShell';
import { SettingsView } from '@/features/settings/SettingsView';

export const metadata = { title: 'Settings' };

export default function Page() {
  return (
    <AdminPage>
      <SettingsView />
    </AdminPage>
  );
}
