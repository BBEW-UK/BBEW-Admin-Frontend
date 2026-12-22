import { ScreenPage } from '@/components/screens/ScreenPage';
import { MyRequestsView } from '@/features/governance/GovernanceViews';

export const metadata = { title: 'My requests' };

export default function Page() {
  return (
    <ScreenPage>
      <MyRequestsView />
    </ScreenPage>
  );
}
