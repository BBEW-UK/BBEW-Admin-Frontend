import { ScreenPage } from '@/components/screens/ScreenPage';
import { CampaignsView } from '@/features/marketing/CampaignsView';

export const metadata = { title: 'Email campaigns' };

export default function Page() {
  return (
    <ScreenPage>
      <CampaignsView />
    </ScreenPage>
  );
}
