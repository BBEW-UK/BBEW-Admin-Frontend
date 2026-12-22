import { ScreenPage } from '@/components/screens/ScreenPage';
import { ProductSettings } from '@/features/settings/StoreSettings';

export const metadata = { title: 'Product settings' };

export default function Page() {
  return (
    <ScreenPage>
      <ProductSettings />
    </ScreenPage>
  );
}
