import { AdminPage } from '@/components/layout/AdminShell';
import { ProductEditor } from '@/features/products/ProductEditor';

export const metadata = { title: 'Add product' };

export default function Page() {
  return (
    <AdminPage permission="catalogue:EDIT">
      <ProductEditor />
    </AdminPage>
  );
}
