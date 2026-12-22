import { AdminPage } from '@/components/layout/AdminShell';
import { TradeApplicationsView } from '@/features/trade-applications/TradeApplicationsView';

export const metadata = { title: 'Trade applications' };

export default function Page() {
  return (
    <AdminPage permission="trade_applications:VIEW">
      <TradeApplicationsView />
    </AdminPage>
  );
}
