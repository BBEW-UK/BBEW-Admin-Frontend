import { ScreenPage } from '@/components/screens/ScreenPage';
import { ArticleEditor } from '@/features/blog/ArticleEditor';

export const metadata = { title: 'Edit news' };

export default function Page() {
  return (
    <ScreenPage>
      <ArticleEditor kind="news" />
    </ScreenPage>
  );
}
