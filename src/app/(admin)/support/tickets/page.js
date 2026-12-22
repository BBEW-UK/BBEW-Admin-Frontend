import { ScreenPage } from '@/components/screens/ScreenPage';
import { TicketsView } from '@/features/support/TicketsView';

export const metadata = { title: 'Support tickets' };

export default function Page() {
  return (
    <ScreenPage>
      <TicketsView />
    </ScreenPage>
  );
}
