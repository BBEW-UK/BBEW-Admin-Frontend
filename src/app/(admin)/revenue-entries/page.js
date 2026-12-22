import { ScreenPage } from '@/components/screens/ScreenPage';
import { RevenueEntriesView } from '@/features/revenue/RevenueEntriesView';

export const metadata = { title: 'Revenue entries' };

export default function Page() {
  return (
    <ScreenPage>
      <RevenueEntriesView />
    </ScreenPage>
  );
}
