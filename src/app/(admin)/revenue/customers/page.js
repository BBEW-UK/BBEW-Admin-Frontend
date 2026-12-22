import { ScreenPage } from '@/components/screens/ScreenPage';
import { RevenueCustomers } from '@/features/revenue/RevenueViews';

export const metadata = { title: 'Revenue by customer' };

export default function Page() {
  return (
    <ScreenPage>
      <RevenueCustomers />
    </ScreenPage>
  );
}
