import { ScreenPage } from '@/components/screens/ScreenPage';
import { PaymentsView } from '@/features/payments/PaymentsView';

export const metadata = { title: 'Guest payments' };

export default function Page() {
  return (
    <ScreenPage>
      <PaymentsView variant="guest" />
    </ScreenPage>
  );
}
