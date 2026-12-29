import { AdminPage } from '@/components/layout/AdminShell';
import { ApprovalsView } from '@/features/approvals/ApprovalsView';

export const metadata = { title: 'Approval queue' };

export default function Page() {
  return (
    <AdminPage permission="approvals:VIEW">
      <ApprovalsView />
    </AdminPage>
  );
}
