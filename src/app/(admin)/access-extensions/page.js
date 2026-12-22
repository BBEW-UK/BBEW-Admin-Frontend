import { ScreenPage } from '@/components/screens/ScreenPage';
import { AccessExtensionsView } from '@/features/governance/GovernanceViews';

export const metadata = { title: 'Temporary access' };

export default function Page() {
  return (
    <ScreenPage>
      <AccessExtensionsView />
    </ScreenPage>
  );
}
