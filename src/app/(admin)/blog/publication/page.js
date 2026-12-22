import { ScreenPage } from '@/components/screens/ScreenPage';
import { PublicationView } from '@/features/blog/BlogViews';

export const metadata = { title: 'Publication management' };

export default function Page() {
  return (
    <ScreenPage>
      <PublicationView />
    </ScreenPage>
  );
}
