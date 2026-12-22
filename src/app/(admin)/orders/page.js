import { ScreenPage } from '@/components/screens/ScreenPage';
import { OrdersView } from '@/features/orders/OrdersView';

export const metadata = { title: 'Orders' };

export default function Page() {
  return (
    <ScreenPage>
      <OrdersView />
    </ScreenPage>
  );
}
