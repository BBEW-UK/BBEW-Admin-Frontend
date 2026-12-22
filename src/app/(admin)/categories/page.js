import { AdminPage } from '@/components/layout/AdminShell';
import { CategoriesView } from '@/features/categories/CategoriesView';

export const metadata = { title: 'Categories' };

export default function Page() {
  return (
    <AdminPage permission="catalogue:VIEW">
      <CategoriesView />
    </AdminPage>
  );
}
