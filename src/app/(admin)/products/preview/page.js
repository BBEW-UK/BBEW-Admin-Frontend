import { Suspense } from 'react';

import { AdminPage } from '@/components/layout/AdminShell';
import { RecordSkeleton } from '@/components/screens/RecordScreen';
import { ProductPreview } from '@/features/products/ProductPreview';

export const metadata = { title: 'Product preview' };

/** /products/preview?id=<uuid>: the product page as customers see it. */
export default function Page() {
  return (
    <AdminPage permission="catalogue:VIEW">
      <Suspense fallback={<RecordSkeleton />}>
        <ProductPreview />
      </Suspense>
    </AdminPage>
  );
}
