import { ScreenPage } from '@/components/screens/ScreenPage';
import { RevenueMonthly } from '@/features/revenue/RevenueViews';

export const metadata = { title: 'Monthly revenue' };

export default function Page() {
  return (
    <ScreenPage>
      <RevenueMonthly />
    </ScreenPage>
  );
}
