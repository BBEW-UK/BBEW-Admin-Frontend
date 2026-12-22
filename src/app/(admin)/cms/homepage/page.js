import { ScreenPage } from '@/components/screens/ScreenPage';
import { HomepageManager } from '@/features/cms/CmsViews';

export const metadata = { title: 'Homepage management' };

export default function Page() {
  return (
    <ScreenPage>
      <HomepageManager />
    </ScreenPage>
  );
}
