import { ScreenPage } from '@/components/screens/ScreenPage';
import { QuotationEditor } from '@/features/quotations/QuotationEditor';

export const metadata = { title: 'Prepare quotation' };

export default function Page() {
  return (
    <ScreenPage>
      <QuotationEditor />
    </ScreenPage>
  );
}
