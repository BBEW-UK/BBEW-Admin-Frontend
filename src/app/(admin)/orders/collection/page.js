import { ScreenPage } from '@/components/screens/ScreenPage';
import { CollectionView } from '@/features/orders/CollectionView';

export const metadata = { title: 'Click & Collect' };

export default function Page() {
  return (
    <ScreenPage>
      <CollectionView />
    </ScreenPage>
  );
}
