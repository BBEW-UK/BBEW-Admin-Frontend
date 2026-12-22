import { ScreenPage } from '@/components/screens/ScreenPage';
import { BasketDetail } from '@/features/baskets/BasketDetail';

export const metadata = { title: 'Basket' };

export default function Page() {
  return (
    <ScreenPage>
      <BasketDetail />
    </ScreenPage>
  );
}
