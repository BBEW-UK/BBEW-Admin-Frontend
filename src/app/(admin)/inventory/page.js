import { ScreenPage } from '@/components/screens/ScreenPage';
import { InventoryOverview } from '@/features/inventory/InventoryViews';

export const metadata = { title: 'Inventory' };

export default function Page() {
  return (
    <ScreenPage>
      <InventoryOverview />
    </ScreenPage>
  );
}
