import { ScreenPage } from '@/components/screens/ScreenPage';
import { VatDeliverySettings } from '@/features/settings/StoreSettings';

export const metadata = { title: 'VAT and delivery' };

export default function Page() {
  return (
    <ScreenPage>
      <VatDeliverySettings />
    </ScreenPage>
  );
}
