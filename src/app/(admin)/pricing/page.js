import { ScreenPage } from '@/components/screens/ScreenPage';
import { PricingView } from '@/features/pricing/PricingViews';

export const metadata = { title: 'Trade pricing and discounts' };

export default function Page() {
  return (
    <ScreenPage>
      <PricingView />
    </ScreenPage>
  );
}
