import { Suspense } from 'react';

import { AdminPage } from '@/components/layout/AdminShell';
import { ReviewPage, ReviewSkeleton } from '@/features/imports/ImportReview';

export const metadata = { title: 'Review import' };

/** /imports/review?id=<uuid>: a query parameter for the same reason as /products/edit. */
export default function Page() {
  return (
    <AdminPage permission="catalogue:VIEW">
      <Suspense fallback={<ReviewSkeleton />}>
        <ReviewPage />
      </Suspense>
    </AdminPage>
  );
}
