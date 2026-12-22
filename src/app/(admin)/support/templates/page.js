import { ScreenPage } from '@/components/screens/ScreenPage';
import { TemplatesView } from '@/features/support/SupportAdmin';

export const metadata = { title: 'Saved responses' };

export default function Page() {
  return (
    <ScreenPage>
      <TemplatesView />
    </ScreenPage>
  );
}
