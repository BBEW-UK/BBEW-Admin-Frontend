import { ScreenPage } from '@/components/screens/ScreenPage';
import { SupportNotificationsView } from '@/features/support/SupportAdmin';

export const metadata = { title: 'Support notifications' };

export default function Page() {
  return (
    <ScreenPage>
      <SupportNotificationsView />
    </ScreenPage>
  );
}
