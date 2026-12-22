import { ScreenPage } from '@/components/screens/ScreenPage';
import { RefundCreate } from '@/features/refunds/RefundCreate';

export const metadata = { title: 'Create refund' };

export default function Page() {
  return (
    <ScreenPage>
      <RefundCreate />
    </ScreenPage>
  );
}
