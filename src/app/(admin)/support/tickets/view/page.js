import { ScreenPage } from '@/components/screens/ScreenPage';
import { TicketWorkspace } from '@/features/support/TicketWorkspace';

export const metadata = { title: 'Ticket' };

export default function Page() {
  return (
    <ScreenPage>
      <TicketWorkspace />
    </ScreenPage>
  );
}
