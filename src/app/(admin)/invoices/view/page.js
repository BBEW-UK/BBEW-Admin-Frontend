import { ScreenPage } from '@/components/screens/ScreenPage';
import { InvoiceDetail } from '@/features/invoices/InvoiceDetail';

export const metadata = { title: 'Invoice' };

export default function Page() {
  return (
    <ScreenPage>
      <InvoiceDetail />
    </ScreenPage>
  );
}
