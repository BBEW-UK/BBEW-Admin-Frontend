import { ScreenPage } from '@/components/screens/ScreenPage';
import { BusinessSettings } from '@/features/settings/StoreSettings';

export const metadata = { title: 'Business information' };

export default function Page() {
  return (
    <ScreenPage>
      <BusinessSettings />
    </ScreenPage>
  );
}
