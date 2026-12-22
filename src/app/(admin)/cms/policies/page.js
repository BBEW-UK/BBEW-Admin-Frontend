import { ScreenPage } from '@/components/screens/ScreenPage';
import { PoliciesView } from '@/features/cms/CmsViews';

export const metadata = { title: 'Policies' };

export default function Page() {
  return (
    <ScreenPage>
      <PoliciesView />
    </ScreenPage>
  );
}
