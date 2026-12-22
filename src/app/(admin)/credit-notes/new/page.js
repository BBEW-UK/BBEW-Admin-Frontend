import { ScreenPage } from '@/components/screens/ScreenPage';
import { CreditNoteCreate } from '@/features/creditNotes/CreditNoteCreate';

export const metadata = { title: 'Create credit note' };

export default function Page() {
  return (
    <ScreenPage>
      <CreditNoteCreate />
    </ScreenPage>
  );
}
