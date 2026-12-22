import { AdminPage } from '@/components/layout/AdminShell';
import { UiKitView } from '@/features/ui-kit/UiKitView';

export const metadata = { title: 'UI kit' };

export default function Page() {
  return (
    <AdminPage>
      <UiKitView />
    </AdminPage>
  );
}
