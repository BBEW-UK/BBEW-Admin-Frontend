import { AdminPage } from '@/components/layout/AdminShell';
import { ApprovalsView } from '@/features/approvals/ApprovalsView';

export const metadata = { title: 'Approval queue' };

export default function Page() {
  return (
    <AdminPage>
      <ApprovalsView />
    </AdminPage>
  );
}
