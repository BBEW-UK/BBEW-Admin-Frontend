import { ScreenPage } from '@/components/screens/ScreenPage';
import { CatalogueSetupView } from '@/features/catalogue-setup/CatalogueSetupView';

export const metadata = { title: 'Catalogue setup' };

export default function Page() {
  return (
    <ScreenPage permission="catalogue:VIEW">
      <CatalogueSetupView />
    </ScreenPage>
  );
}
