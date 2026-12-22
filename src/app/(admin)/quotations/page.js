import { ScreenPage } from '@/components/screens/ScreenPage';
import { QuotationsView } from '@/features/quotations/QuotationsView';

export const metadata = { title: 'Quotations' };

export default function Page() {
  return (
    <ScreenPage>
      <QuotationsView />
    </ScreenPage>
  );
}
