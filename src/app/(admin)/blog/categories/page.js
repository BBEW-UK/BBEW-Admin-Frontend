import { ScreenPage } from '@/components/screens/ScreenPage';
import { BlogCategoriesView } from '@/features/blog/BlogViews';

export const metadata = { title: 'Blog categories' };

export default function Page() {
  return (
    <ScreenPage>
      <BlogCategoriesView />
    </ScreenPage>
  );
}
