import { ScreenPage } from '@/components/screens/ScreenPage';
import { OrderDetail } from '@/features/orders/OrderDetail';

export const metadata = { title: 'Order' };

export default function Page() {
  return (
    <ScreenPage>
      <OrderDetail />
    </ScreenPage>
  );
}
