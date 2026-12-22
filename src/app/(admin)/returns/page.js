import { ScreenPage } from '@/components/screens/ScreenPage';
import { ReturnsView } from '@/features/returns/ReturnsView';

export const metadata = { title: 'Returns' };

export default function Page() {
  return (
    <ScreenPage>
      <ReturnsView />
    </ScreenPage>
  );
}
