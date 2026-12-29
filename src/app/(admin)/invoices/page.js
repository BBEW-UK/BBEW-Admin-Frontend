import { ScreenPage } from '@/components/screens/ScreenPage';
import { InvoicesView } from '@/features/invoices/InvoicesView';
import { PERMISSIONS } from '@/lib/auth/permissions';

export const metadata = { title: 'Invoices' };

export default function Page() {
  return (
    <ScreenPage permission={PERMISSIONS.INVOICES_VIEW}>
      <InvoicesView />
    </ScreenPage>
  );
}
