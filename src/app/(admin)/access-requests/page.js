import { ScreenPage } from '@/components/screens/ScreenPage';
import { AccessRequestsView } from '@/features/governance/GovernanceViews';

export const metadata = { title: 'Access requests' };

export default function Page() {
  return (
    <ScreenPage>
      <AccessRequestsView />
    </ScreenPage>
  );
}
