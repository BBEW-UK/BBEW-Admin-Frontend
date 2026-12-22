import { ScreenPage } from '@/components/screens/ScreenPage';
import { BannersView } from '@/features/cms/CmsViews';

export const metadata = { title: 'Banners' };

export default function Page() {
  return (
    <ScreenPage>
      <BannersView />
    </ScreenPage>
  );
}
