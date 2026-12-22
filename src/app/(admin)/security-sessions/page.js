import { ScreenPage } from '@/components/screens/ScreenPage';
import { SecuritySessionsView } from '@/features/governance/GovernanceViews';

export const metadata = { title: 'Security and sessions' };

export default function Page() {
  return (
    <ScreenPage>
      <SecuritySessionsView />
    </ScreenPage>
  );
}
