import { ScreenPage } from '@/components/screens/ScreenPage';
import { FeedbackView } from '@/features/support/SupportAdmin';

export const metadata = { title: 'Customer feedback' };

export default function Page() {
  return (
    <ScreenPage>
      <FeedbackView />
    </ScreenPage>
  );
}
