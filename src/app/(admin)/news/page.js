import { ScreenPage } from '@/components/screens/ScreenPage';
import { BlogListView } from '@/features/blog/BlogViews';

export const metadata = { title: 'News' };

export default function Page() {
  return (
    <ScreenPage>
      <BlogListView kind="news" />
    </ScreenPage>
  );
}
