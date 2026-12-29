import { ScreenPage } from '@/components/screens/ScreenPage';
import { RefundCreate } from '@/features/refunds/RefundCreate';
import { PERMISSIONS } from '@/lib/auth/permissions';

export const metadata = { title: 'Create refund' };

export default function Page() {
  return (
    <ScreenPage permission={PERMISSIONS.REFUNDS_CREATE}>
      <RefundCreate />
    </ScreenPage>
  );
}
