import { ScreenPage } from '@/components/screens/ScreenPage';
import { RevenueEntryEditor } from '@/features/revenue/RevenueEntryEditor';

export const metadata = { title: 'Edit revenue entry' };

export default function Page() {
  return (
    <ScreenPage>
      <RevenueEntryEditor />
    </ScreenPage>
  );
}
