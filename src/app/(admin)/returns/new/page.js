import { ScreenPage } from '@/components/screens/ScreenPage';
import { ReturnCreate } from '@/features/returns/ReturnCreate';

export const metadata = { title: 'Create return' };

export default function Page() {
  return (
    <ScreenPage>
      <ReturnCreate />
    </ScreenPage>
  );
}
