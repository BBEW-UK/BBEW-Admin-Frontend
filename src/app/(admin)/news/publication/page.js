import { ScreenPage } from '@/components/screens/ScreenPage';
import { PublicationView } from '@/features/blog/BlogViews';

export const metadata = { title: 'News publication' };

export default function Page() {
  return (
    <ScreenPage>
      <PublicationView kind="news" />
    </ScreenPage>
  );
}
