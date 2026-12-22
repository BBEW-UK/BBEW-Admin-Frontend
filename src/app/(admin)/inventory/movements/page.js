import { ScreenPage } from '@/components/screens/ScreenPage';
import { MovementsView } from '@/features/inventory/InventoryViews';

export const metadata = { title: 'Stock movements' };

export default function Page() {
  return (
    <ScreenPage>
      <MovementsView />
    </ScreenPage>
  );
}
