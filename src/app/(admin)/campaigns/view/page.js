import { ScreenPage } from '@/components/screens/ScreenPage';
import { CampaignDetail } from '@/features/marketing/CampaignEditor';

export const metadata = { title: 'Campaign' };

export default function Page() {
  return (
    <ScreenPage>
      <CampaignDetail />
    </ScreenPage>
  );
}
