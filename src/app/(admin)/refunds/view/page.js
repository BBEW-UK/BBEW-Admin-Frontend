import { ScreenPage } from '@/components/screens/ScreenPage';
import { RefundDetail } from '@/features/refunds/RefundDetail';

export const metadata = { title: 'Refund' };

export default function Page() {
  return (
    <ScreenPage>
      <RefundDetail />
    </ScreenPage>
  );
}
