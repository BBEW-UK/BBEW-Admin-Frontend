import { ScreenPage } from '@/components/screens/ScreenPage';
import { OrdersView } from '@/features/orders/OrdersView';

export const metadata = { title: 'Guest orders' };

export default function Page() {
  return (
    <ScreenPage>
      <OrdersView customerType="GUEST" />
    </ScreenPage>
  );
}
