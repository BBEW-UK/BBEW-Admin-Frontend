import { ScreenPage } from '@/components/screens/ScreenPage';
import { PaymentsView } from '@/features/payments/PaymentsView';

export const metadata = { title: 'Payments' };

export default function Page() {
  return (
    <ScreenPage>
      <PaymentsView variant="all" />
    </ScreenPage>
  );
}
