import { ScreenPage } from '@/components/screens/ScreenPage';
import { AgentsView } from '@/features/support/SupportAdmin';

export const metadata = { title: 'Support agents' };

export default function Page() {
  return (
    <ScreenPage>
      <AgentsView />
    </ScreenPage>
  );
}
