import { ScreenPage } from '@/components/screens/ScreenPage';
import { PaymentsView } from '@/features/payments/PaymentsView';

export const metadata = { title: 'Order payments' };

export default function Page() {
  return (
    <ScreenPage>
      <PaymentsView variant="orders" />
    </ScreenPage>
  );
}
