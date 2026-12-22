import { ScreenPage } from '@/components/screens/ScreenPage';
import { ContactInfoView } from '@/features/cms/CmsViews';

export const metadata = { title: 'Contact information' };

export default function Page() {
  return (
    <ScreenPage>
      <ContactInfoView />
    </ScreenPage>
  );
}
