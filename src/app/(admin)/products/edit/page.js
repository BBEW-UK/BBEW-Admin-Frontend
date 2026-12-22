import { Suspense } from 'react';

import { AdminPage } from '@/components/layout/AdminShell';
import { EditProductPage, EditorSkeleton } from '@/features/products/ProductEditor';

export const metadata = { title: 'Product' };

/**
 * /products/edit?id=<uuid>. The id is a query parameter rather than a [productId]
 * segment so the admin shell (which reads the pathname) stays in the prerendered static
 * shell; reading search params needs the Suspense boundary (Cache Components).
 */
export default function Page() {
  return (
    <AdminPage permission="catalogue:VIEW">
      <Suspense fallback={<EditorSkeleton />}>
        <EditProductPage />
      </Suspense>
    </AdminPage>
  );
}
