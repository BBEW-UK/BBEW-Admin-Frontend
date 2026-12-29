import { ScreenPage } from '@/components/screens/ScreenPage';
import { SubscribersView } from '@/features/marketing/SubscribersView';

export const metadata = { title: 'News subscribers' };

export default function Page() {
  return (
    <ScreenPage>
      <SubscribersView />
    </ScreenPage>
  );
}
