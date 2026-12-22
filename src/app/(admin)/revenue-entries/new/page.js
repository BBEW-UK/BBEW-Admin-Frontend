import { ScreenPage } from '@/components/screens/ScreenPage';
import { RevenueEntryEditor } from '@/features/revenue/RevenueEntryEditor';

export const metadata = { title: 'Add revenue entry' };

export default function Page() {
  return (
    <ScreenPage>
      <RevenueEntryEditor />
    </ScreenPage>
  );
}
