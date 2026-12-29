import { ScreenPage } from '@/components/screens/ScreenPage';
import { InvoiceEditor } from '@/features/invoices/InvoiceEditor';
import { PERMISSIONS } from '@/lib/auth/permissions';

export const metadata = { title: 'Edit invoice' };

export default function Page() {
  return (
    <ScreenPage permission={PERMISSIONS.INVOICES_EDIT}>
      <InvoiceEditor />
    </ScreenPage>
  );
}
