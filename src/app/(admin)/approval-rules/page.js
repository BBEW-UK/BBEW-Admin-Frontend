import { ScreenPage } from '@/components/screens/ScreenPage';
import { ApprovalRulesView } from '@/features/governance/GovernanceViews';

export const metadata = { title: 'Approval rules' };

export default function Page() {
  return (
    <ScreenPage>
      <ApprovalRulesView />
    </ScreenPage>
  );
}
