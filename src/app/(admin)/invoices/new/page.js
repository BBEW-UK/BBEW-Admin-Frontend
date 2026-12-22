import { ScreenPage } from '@/components/screens/ScreenPage';
import { InvoiceEditor } from '@/features/invoices/InvoiceEditor';

export const metadata = { title: 'Draft invoice' };

export default function Page() {
  return (
    <ScreenPage>
      <InvoiceEditor />
    </ScreenPage>
  );
}
