import { ScreenPage } from '@/components/screens/ScreenPage';
import { CreditNoteCreate } from '@/features/creditNotes/CreditNoteCreate';
import { PERMISSIONS } from '@/lib/auth/permissions';

export const metadata = { title: 'Create credit note' };

export default function Page() {
  return (
    <ScreenPage permission={PERMISSIONS.INVOICES_EDIT}>
      <CreditNoteCreate />
    </ScreenPage>
  );
}
