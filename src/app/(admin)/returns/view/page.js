import { ScreenPage } from '@/components/screens/ScreenPage';
import { ReturnDetail } from '@/features/returns/ReturnDetail';

export const metadata = { title: 'Return' };

export default function Page() {
  return (
    <ScreenPage>
      <ReturnDetail />
    </ScreenPage>
  );
}
