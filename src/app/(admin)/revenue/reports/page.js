import { ScreenPage } from '@/components/screens/ScreenPage';
import { RevenueReports } from '@/features/revenue/RevenueViews';

export const metadata = { title: 'Revenue reports' };

export default function Page() {
  return (
    <ScreenPage>
      <RevenueReports />
    </ScreenPage>
  );
}
