import { ScreenPage } from '@/components/screens/ScreenPage';
import { GuestDetail } from '@/features/guests/GuestDetail';

export const metadata = { title: 'Guest' };

export default function Page() {
  return (
    <ScreenPage>
      <GuestDetail />
    </ScreenPage>
  );
}
