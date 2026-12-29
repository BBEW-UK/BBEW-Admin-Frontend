import { ScreenPage } from '@/components/screens/ScreenPage';
import { PaymentsView } from '@/features/payments/PaymentsView';
import { PERMISSIONS } from '@/lib/auth/permissions';

export const metadata = { title: 'Order payments' };

export default function Page() {
  return (
    <ScreenPage permission={PERMISSIONS.PAYMENTS_VIEW}>
      <PaymentsView variant="orders" />
    </ScreenPage>
  );
}
