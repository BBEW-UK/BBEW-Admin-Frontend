import { ScreenPage } from '@/components/screens/ScreenPage';
import { ContactSettings } from '@/features/settings/StoreSettings';

export const metadata = { title: 'Contact settings' };

export default function Page() {
  return (
    <ScreenPage>
      <ContactSettings />
    </ScreenPage>
  );
}
