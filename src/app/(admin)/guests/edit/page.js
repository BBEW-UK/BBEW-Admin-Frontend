import { ScreenPage } from '@/components/screens/ScreenPage';
import { GuestEdit } from '@/features/guests/GuestEdit';

export const metadata = { title: 'Edit guest' };

export default function Page() {
  return (
    <ScreenPage>
      <GuestEdit />
    </ScreenPage>
  );
}
