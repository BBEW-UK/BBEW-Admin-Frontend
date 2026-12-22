import { ScreenPage } from '@/components/screens/ScreenPage';
import { SupportDashboard } from '@/features/support/SupportDashboard';

export const metadata = { title: 'Support' };

export default function Page() {
  return (
    <ScreenPage>
      <SupportDashboard />
    </ScreenPage>
  );
}
