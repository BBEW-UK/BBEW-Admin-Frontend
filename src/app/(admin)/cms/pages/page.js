import { ScreenPage } from '@/components/screens/ScreenPage';
import { StaticPagesView } from '@/features/cms/CmsViews';

export const metadata = { title: 'Static pages' };

export default function Page() {
  return (
    <ScreenPage>
      <StaticPagesView />
    </ScreenPage>
  );
}
