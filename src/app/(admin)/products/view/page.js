import { Suspense } from 'react';

import { AdminPage } from '@/components/layout/AdminShell';
import { RecordSkeleton } from '@/components/screens/RecordScreen';
import { ProductDetail } from '@/features/products/ProductDetail';

export const metadata = { title: 'Product details' };

/** /products/view?id=<uuid>: a query parameter for the same reason as /products/edit. */
export default function Page() {
  return (
    <AdminPage permission="catalogue:VIEW">
      <Suspense fallback={<RecordSkeleton />}>
        <ProductDetail />
      </Suspense>
    </AdminPage>
  );
}
