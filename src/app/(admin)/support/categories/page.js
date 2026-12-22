import { ScreenPage } from '@/components/screens/ScreenPage';
import { TicketCategoriesView } from '@/features/support/SupportAdmin';

export const metadata = { title: 'Ticket categories' };

export default function Page() {
  return (
    <ScreenPage>
      <TicketCategoriesView />
    </ScreenPage>
  );
}
