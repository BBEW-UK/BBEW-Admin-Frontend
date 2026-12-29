import { ScreenPage } from '@/components/screens/ScreenPage';
import { BlogListView } from '@/features/blog/BlogViews';

export const metadata = { title: 'Blogs' };

export default function Page() {
  return (
    <ScreenPage>
      <BlogListView />
    </ScreenPage>
  );
}
