import { ScreenPage } from '@/components/screens/ScreenPage';
import { CustomersView } from '@/features/customers/CustomersView';

export const metadata = { title: 'Customers' };

export default function Page() {
  return (
    <ScreenPage permission="customers:VIEW">
      <CustomersView />
    </ScreenPage>
  );
}
