import { ScreenPage } from '@/components/screens/ScreenPage';
import { ProductsView } from '@/features/products/ProductsView';

export const metadata = { title: 'Products' };

export default function Page() {
  return (
    <ScreenPage permission="catalogue:VIEW">
      <ProductsView />
    </ScreenPage>
  );
}
