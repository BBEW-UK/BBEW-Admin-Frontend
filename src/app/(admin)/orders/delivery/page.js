import { ScreenPage } from '@/components/screens/ScreenPage';
import { DeliveryView } from '@/features/orders/DeliveryView';

export const metadata = { title: 'Delivery and tracking' };

export default function Page() {
  return (
    <ScreenPage>
      <DeliveryView />
    </ScreenPage>
  );
}
