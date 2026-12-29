import { ScreenPage } from '@/components/screens/ScreenPage';
import { RefundDetail } from '@/features/refunds/RefundDetail';
import { PERMISSIONS } from '@/lib/auth/permissions';

export const metadata = { title: 'Refund' };

export default function Page() {
  return (
    <ScreenPage permission={PERMISSIONS.PAYMENTS_VIEW}>
      <RefundDetail />
    </ScreenPage>
  );
}
