import { ScreenPage } from '@/components/screens/ScreenPage';
import { CategorySettings } from '@/features/settings/StoreSettings';

export const metadata = { title: 'Category settings' };

export default function Page() {
  return (
    <ScreenPage>
      <CategorySettings />
    </ScreenPage>
  );
}
