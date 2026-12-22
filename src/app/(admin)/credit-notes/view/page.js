import { ScreenPage } from '@/components/screens/ScreenPage';
import { CreditNoteDetail } from '@/features/creditNotes/CreditNoteDetail';

export const metadata = { title: 'Credit note' };

export default function Page() {
  return (
    <ScreenPage>
      <CreditNoteDetail />
    </ScreenPage>
  );
}
