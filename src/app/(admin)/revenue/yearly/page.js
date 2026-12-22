import { ScreenPage } from '@/components/screens/ScreenPage';
import { RevenueYearly } from '@/features/revenue/RevenueViews';

export const metadata = { title: 'Yearly revenue' };

export default function Page() {
  return (
    <ScreenPage>
      <RevenueYearly />
    </ScreenPage>
  );
}
