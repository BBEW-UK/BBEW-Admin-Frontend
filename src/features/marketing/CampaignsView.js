'use client';

import { Plus } from 'lucide-react';

import { ListScreen } from '@/components/screens/ListScreen';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Stacked } from '@/components/ui/DataTable';
import { formatDateTime, formatInteger } from '@/lib/format';
import { AUDIENCES, campaignsService } from '@/lib/services/marketing';

/** What a campaign goes to, in words. */
const audienceText = (c) => (c.audience === 'CHOSEN' ? `${formatInteger(c.accountIds.length)} chosen accounts` : AUDIENCES.find((a) => a.value === c.audience).label);

/** Email campaigns to Trade accounts and customers. */
export function CampaignsView() {
  return (
    <ListScreen
      id="campaigns"
      eyebrow="Content"
      title="Email campaigns"
      description="Send one email to all Trade accounts, all customers, or the accounts you choose."
      actions={
        <Button icon={Plus} href="/campaigns/new">
          New campaign
        </Button>
      }
      tabs={[
        { value: 'DRAFT', label: 'Drafts' },
        { value: 'SENT', label: 'Sent' },
      ]}
      tabLabel="Campaign status"
      load={campaignsService.list}
      counts={campaignsService.counts}
      searchPlaceholder="Search campaign or subject…"
      columns={[
        { key: 'name', header: 'Campaign', primary: true, cell: (c) => <Stacked main={c.name} detail={c.subject || 'No subject yet'} /> },
        { key: 'audience', header: 'Audience', mobile: 'subtitle', cell: audienceText },
        { key: 'sentTo', header: 'Sent to', align: 'right', cell: (c) => (c.sentTo === null ? '—' : formatInteger(c.sentTo)) },
        { key: 'date', header: 'Updated or sent', cell: (c) => formatDateTime(c.sentAt ?? c.updatedAt) },
        { key: 'status', header: 'Status', mobile: 'end', cell: (c) => <StatusBadge status={c.status} /> },
      ]}
      rowHref={(c) => `/campaigns/view?id=${c.id}`}
      caption="Email campaigns"
      empty={{ title: 'No campaigns here' }}
    />
  );
}
