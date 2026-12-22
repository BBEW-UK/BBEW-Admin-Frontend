import { ScreenPage } from '@/components/screens/ScreenPage';
import { AdjustmentsView } from '@/features/inventory/InventoryViews';

export const metadata = { title: 'Stock adjustments' };

export default function Page() {
  return (
    <ScreenPage>
      <AdjustmentsView />
    </ScreenPage>
  );
}
