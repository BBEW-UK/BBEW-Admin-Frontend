import { ScreenPage } from '@/components/screens/ScreenPage';
import { CampaignNew } from '@/features/marketing/CampaignEditor';

export const metadata = { title: 'New campaign' };

export default function Page() {
  return (
    <ScreenPage>
      <CampaignNew />
    </ScreenPage>
  );
}
