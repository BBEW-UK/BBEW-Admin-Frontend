import { ScreenPage } from '@/components/screens/ScreenPage';
import { SupportSettingsView } from '@/features/support/SupportAdmin';

export const metadata = { title: 'Support settings' };

export default function Page() {
  return (
    <ScreenPage>
      <SupportSettingsView />
    </ScreenPage>
  );
}
