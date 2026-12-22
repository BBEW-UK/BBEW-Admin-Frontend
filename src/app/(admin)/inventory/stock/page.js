import { ScreenPage } from '@/components/screens/ScreenPage';
import { StockView } from '@/features/inventory/InventoryViews';

export const metadata = { title: 'Stock' };

export default function Page() {
  return (
    <ScreenPage>
      <StockView />
    </ScreenPage>
  );
}
