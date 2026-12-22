import { ScreenPage } from '@/components/screens/ScreenPage';
import { GeneralSettings } from '@/features/settings/StoreSettings';

export const metadata = { title: 'General settings' };

export default function Page() {
  return (
    <ScreenPage>
      <GeneralSettings />
    </ScreenPage>
  );
}
