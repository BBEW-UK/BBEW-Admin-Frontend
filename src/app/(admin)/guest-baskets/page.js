import { ScreenPage } from '@/components/screens/ScreenPage';
import { BasketsView } from '@/features/baskets/BasketsView';

export const metadata = { title: 'Guest baskets' };

export default function Page() {
  return (
    <ScreenPage>
      <BasketsView customerType="GUEST" />
    </ScreenPage>
  );
}
