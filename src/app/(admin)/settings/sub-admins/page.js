import { ScreenPage } from '@/components/screens/ScreenPage';
import { SubAdminSettings } from '@/features/settings/StoreSettings';

export const metadata = { title: 'Sub-admins' };

export default function Page() {
  return (
    <ScreenPage>
      <SubAdminSettings />
    </ScreenPage>
  );
}
