import { ScreenPage } from '@/components/screens/ScreenPage';
import { InvoicesView } from '@/features/invoices/InvoicesView';

export const metadata = { title: 'Invoices' };

export default function Page() {
  return (
    <ScreenPage>
      <InvoicesView />
    </ScreenPage>
  );
}
