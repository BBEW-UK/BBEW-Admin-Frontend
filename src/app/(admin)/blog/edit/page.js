import { ScreenPage } from '@/components/screens/ScreenPage';
import { ArticleEditor } from '@/features/blog/ArticleEditor';

export const metadata = { title: 'Edit article' };

export default function Page() {
  return (
    <ScreenPage>
      <ArticleEditor />
    </ScreenPage>
  );
}
