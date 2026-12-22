import { ScreenPage } from '@/components/screens/ScreenPage';
import { BasketsView } from '@/features/baskets/BasketsView';

export const metadata = { title: 'Baskets' };

export default function Page() {
  return (
    <ScreenPage>
      <BasketsView />
    </ScreenPage>
  );
}
