import { ScreenPage } from '@/components/screens/ScreenPage';
import { SupportAnalytics } from '@/features/support/SupportDashboard';

export const metadata = { title: 'Support analytics' };

export default function Page() {
  return (
    <ScreenPage>
      <SupportAnalytics />
    </ScreenPage>
  );
}
