import { ScreenPage } from '@/components/screens/ScreenPage';
import { CollectionStoresView } from '@/features/settings/CollectionStores';

export const metadata = { title: 'Collection stores' };

export default function Page() {
  return (
    <ScreenPage>
      <CollectionStoresView />
    </ScreenPage>
  );
}
