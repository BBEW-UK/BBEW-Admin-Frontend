import { ScreenPage } from '@/components/screens/ScreenPage';
import { RevenueDaily } from '@/features/revenue/RevenueViews';

export const metadata = { title: 'Daily revenue' };

export default function Page() {
  return (
    <ScreenPage>
      <RevenueDaily />
    </ScreenPage>
  );
}
