import { ScreenPage } from '@/components/screens/ScreenPage';
import { PaymentReceipt } from '@/features/payments/PaymentReceipt';

export const metadata = { title: 'Payment receipt' };

export default function Page() {
  return (
    <ScreenPage>
      <PaymentReceipt />
    </ScreenPage>
  );
}
