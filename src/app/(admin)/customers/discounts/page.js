import { ScreenPage } from '@/components/screens/ScreenPage';
import { CustomerDiscountsView } from '@/features/pricing/PricingViews';

export const metadata = { title: 'Customer pricing' };

export default function Page() {
  return (
    <ScreenPage>
      <CustomerDiscountsView />
    </ScreenPage>
  );
}
