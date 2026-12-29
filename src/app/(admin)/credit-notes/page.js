import { ScreenPage } from '@/components/screens/ScreenPage';
import { CreditNotesView } from '@/features/creditNotes/CreditNotesView';
import { PERMISSIONS } from '@/lib/auth/permissions';

export const metadata = { title: 'Credit notes' };

export default function Page() {
  return (
    <ScreenPage permission={PERMISSIONS.INVOICES_VIEW}>
      <CreditNotesView />
    </ScreenPage>
  );
}
