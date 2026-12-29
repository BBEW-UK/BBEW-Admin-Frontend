import { ScreenPage } from '@/components/screens/ScreenPage';
import { CreditNoteDetail } from '@/features/creditNotes/CreditNoteDetail';
import { PERMISSIONS } from '@/lib/auth/permissions';

export const metadata = { title: 'Credit note' };

export default function Page() {
  return (
    <ScreenPage permission={PERMISSIONS.INVOICES_VIEW}>
      <CreditNoteDetail />
    </ScreenPage>
  );
}
