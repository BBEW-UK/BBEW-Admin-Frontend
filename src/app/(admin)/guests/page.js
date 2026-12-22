import { ScreenPage } from '@/components/screens/ScreenPage';
import { GuestsView } from '@/features/guests/GuestsView';

export const metadata = { title: 'Guests' };

export default function Page() {
  return (
    <ScreenPage>
      <GuestsView />
    </ScreenPage>
  );
}
