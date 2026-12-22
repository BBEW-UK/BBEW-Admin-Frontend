import { ScreenPage } from '@/components/screens/ScreenPage';
import { QuotationDetail } from '@/features/quotations/QuotationDetail';

export const metadata = { title: 'Quotation' };

export default function Page() {
  return (
    <ScreenPage>
      <QuotationDetail />
    </ScreenPage>
  );
}
