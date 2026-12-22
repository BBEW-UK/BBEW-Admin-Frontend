import { ScreenPage } from '@/components/screens/ScreenPage';
import { CmsOverview } from '@/features/cms/CmsViews';

export const metadata = { title: 'Website content' };

export default function Page() {
  return (
    <ScreenPage>
      <CmsOverview />
    </ScreenPage>
  );
}
