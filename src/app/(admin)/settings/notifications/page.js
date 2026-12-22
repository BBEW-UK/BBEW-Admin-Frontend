import { ScreenPage } from '@/components/screens/ScreenPage';
import { NotificationSettings } from '@/features/settings/StoreSettings';

export const metadata = { title: 'Notification settings' };

export default function Page() {
  return (
    <ScreenPage>
      <NotificationSettings />
    </ScreenPage>
  );
}
