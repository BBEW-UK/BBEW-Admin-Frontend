import { ScreenPage } from '@/components/screens/ScreenPage';
import { AuditLogsView } from '@/features/governance/GovernanceViews';

export const metadata = { title: 'Audit log' };

export default function Page() {
  return (
    <ScreenPage>
      <AuditLogsView />
    </ScreenPage>
  );
}
