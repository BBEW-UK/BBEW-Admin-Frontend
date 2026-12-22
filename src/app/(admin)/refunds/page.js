import { ScreenPage } from '@/components/screens/ScreenPage';
import { RefundsView } from '@/features/refunds/RefundsView';

export const metadata = { title: 'Refunds' };

export default function Page() {
  return (
    <ScreenPage>
      <RefundsView />
    </ScreenPage>
  );
}
