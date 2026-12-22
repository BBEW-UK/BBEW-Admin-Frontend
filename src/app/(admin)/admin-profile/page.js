import { ScreenPage } from '@/components/screens/ScreenPage';
import { AdminProfileView } from '@/features/governance/GovernanceViews';

export const metadata = { title: 'Admin profile' };

export default function Page() {
  return (
    <ScreenPage>
      <AdminProfileView />
    </ScreenPage>
  );
}
