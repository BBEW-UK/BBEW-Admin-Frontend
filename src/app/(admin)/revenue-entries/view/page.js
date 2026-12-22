import { ScreenPage } from '@/components/screens/ScreenPage';
import { RevenueEntryDetail } from '@/features/revenue/RevenueEntryDetail';

export const metadata = { title: 'Revenue entry' };

export default function Page() {
  return (
    <ScreenPage>
      <RevenueEntryDetail />
    </ScreenPage>
  );
}
