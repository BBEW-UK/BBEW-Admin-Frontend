import { ScreenPage } from '@/components/screens/ScreenPage';
import { RefundsView } from '@/features/refunds/RefundsView';
import { PERMISSIONS } from '@/lib/auth/permissions';

export const metadata = { title: 'Refunds' };

export default function Page() {
  return (
    <ScreenPage permission={PERMISSIONS.PAYMENTS_VIEW}>
      <RefundsView />
    </ScreenPage>
  );
}
