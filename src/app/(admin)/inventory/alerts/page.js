import { ScreenPage } from '@/components/screens/ScreenPage';
import { AlertsView } from '@/features/inventory/InventoryViews';

export const metadata = { title: 'Inventory alerts' };

export default function Page() {
  return (
    <ScreenPage>
      <AlertsView />
    </ScreenPage>
  );
}
