import { ScreenPage } from '@/components/screens/ScreenPage';
import { InvoiceDetail } from '@/features/invoices/InvoiceDetail';
import { PERMISSIONS } from '@/lib/auth/permissions';

export const metadata = { title: 'Invoice' };

export default function Page() {
  return (
    <ScreenPage permission={PERMISSIONS.INVOICES_VIEW}>
      <InvoiceDetail />
    </ScreenPage>
  );
}
