import { ScreenPage } from '@/components/screens/ScreenPage';
import { CreditNotesView } from '@/features/creditNotes/CreditNotesView';

export const metadata = { title: 'Credit notes' };

export default function Page() {
  return (
    <ScreenPage>
      <CreditNotesView />
    </ScreenPage>
  );
}
