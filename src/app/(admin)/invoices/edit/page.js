import { ScreenPage } from '@/components/screens/ScreenPage';
import { InvoiceEditor } from '@/features/invoices/InvoiceEditor';

export const metadata = { title: 'Edit invoice' };

export default function Page() {
  return (
    <ScreenPage>
      <InvoiceEditor />
    </ScreenPage>
  );
}
