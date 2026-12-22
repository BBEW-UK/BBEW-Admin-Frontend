import { ScreenPage } from '@/components/screens/ScreenPage';
import { RevenueOverview } from '@/features/revenue/RevenueViews';

export const metadata = { title: 'Revenue' };

export default function Page() {
  return (
    <ScreenPage>
      <RevenueOverview />
    </ScreenPage>
  );
}
