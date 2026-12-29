import { ScreenPage } from '@/components/screens/ScreenPage';
import { PaymentReceipt } from '@/features/payments/PaymentReceipt';
import { PERMISSIONS } from '@/lib/auth/permissions';

export const metadata = { title: 'Payment receipt' };

export default function Page() {
  return (
    <ScreenPage permission={PERMISSIONS.PAYMENTS_VIEW}>
      <PaymentReceipt />
    </ScreenPage>
  );
}
