import { ScreenPage } from '@/components/screens/ScreenPage';
import { PaymentsView } from '@/features/payments/PaymentsView';
import { PERMISSIONS } from '@/lib/auth/permissions';

export const metadata = { title: 'Payments' };

export default function Page() {
  return (
    <ScreenPage permission={PERMISSIONS.PAYMENTS_VIEW}>
      <PaymentsView variant="all" />
    </ScreenPage>
  );
}
