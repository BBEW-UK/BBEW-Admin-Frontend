import { ScreenPage } from '@/components/screens/ScreenPage';
import { HeaderFooterView } from '@/features/cms/CmsViews';

export const metadata = { title: 'Header and footer' };

export default function Page() {
  return (
    <ScreenPage>
      <HeaderFooterView />
    </ScreenPage>
  );
}
