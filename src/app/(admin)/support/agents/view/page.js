import { ScreenPage } from '@/components/screens/ScreenPage';
import { AgentDetail } from '@/features/support/SupportAdmin';

export const metadata = { title: 'Support agent' };

export default function Page() {
  return (
    <ScreenPage>
      <AgentDetail />
    </ScreenPage>
  );
}
