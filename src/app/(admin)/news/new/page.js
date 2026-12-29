import { ScreenPage } from '@/components/screens/ScreenPage';
import { ArticleEditor } from '@/features/blog/ArticleEditor';

export const metadata = { title: 'Add news' };

export default function Page() {
  return (
    <ScreenPage>
      <ArticleEditor kind="news" />
    </ScreenPage>
  );
}
