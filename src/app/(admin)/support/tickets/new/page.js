import { ScreenPage } from '@/components/screens/ScreenPage';
import { TicketCreate } from '@/features/support/TicketCreate';

export const metadata = { title: 'Create ticket' };

export default function Page() {
  return (
    <ScreenPage>
      <TicketCreate />
    </ScreenPage>
  );
}
