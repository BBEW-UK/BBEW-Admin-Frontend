import { ScreenPage } from '@/components/screens/ScreenPage';
import { CreateOrder } from '@/features/orders/CreateOrder';

export const metadata = { title: 'Create order' };

export default function Page() {
  return (
    <ScreenPage>
      <CreateOrder />
    </ScreenPage>
  );
}
