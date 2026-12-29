'use client';

import { MailPlus, MailX } from 'lucide-react';
import { useLayoutEffect, useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { ActionDialog } from '@/components/screens/ActionDialog';
import { ListScreen } from '@/components/screens/ListScreen';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Stacked } from '@/components/ui/DataTable';
import { TextField } from '@/components/ui/Field';
import { errorMessage } from '@/lib/api/errors';
import { formatDate, humanize } from '@/lib/format';
import { newsletterService } from '@/lib/services/marketing';

const CARDS = [
  { id: 'subscribed', label: 'Subscribed', value: (d) => d.subscribed, caption: () => 'Get every news email' },
  { id: 'recent', label: 'New subscribers', value: (d) => d.recent, caption: () => 'Last 30 days' },
  { id: 'unsubscribed', label: 'Unsubscribed', value: (d) => d.unsubscribed, caption: () => 'Never emailed' },
  { id: 'total', label: 'All addresses', value: (d) => d.total },
];

/** Who gets news by email. People choose for themselves on the storefront. */
export function SubscribersView() {
  const { toast } = useToast();
  const [reloadKey, setReloadKey] = useState(0);
  const [adding, setAdding] = useState(null); // { email, name, source } while the dialog is open
  const [busy, setBusy] = useState(null);
  useLayoutEffect(() => () => setAdding(null), []);
  const reload = () => setReloadKey((k) => k + 1);
  const field = (key) => ({ value: adding?.[key] ?? '', onChange: (e) => setAdding((f) => ({ ...f, [key]: e.target.value })) });

  async function unsubscribe(row) {
    setBusy(row.id);
    try {
      await newsletterService.unsubscribe(row.id);
      toast({ title: `${row.email} unsubscribed`, tone: 'success' });
      reload();
    } catch (error) {
      toast({ title: 'Not unsubscribed', description: errorMessage(error), tone: 'danger' });
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <ListScreen
        back={{ href: '/news', label: 'Back to news' }}
        id="subscribers"
        eyebrow="News"
        title="News subscribers"
        description="Only subscribed people get news by email. Customers subscribe and unsubscribe in their account or from the link in any news email."
        actions={
          <Button icon={MailPlus} onClick={() => setAdding({ email: '', name: '', source: '' })}>
            Add subscriber
          </Button>
        }
        kpis={{ label: 'Subscriber summary', cards: CARDS, load: newsletterService.summary }}
        tabs={[
          { value: 'SUBSCRIBED', label: 'Subscribed' },
          { value: 'UNSUBSCRIBED', label: 'Unsubscribed' },
        ]}
        tabLabel="Subscription"
        load={newsletterService.list}
        counts={newsletterService.counts}
        searchPlaceholder="Search email or name…"
        columns={[
          { key: 'email', header: 'Email', primary: true, cell: (x) => <Stacked main={x.email} detail={x.name ?? 'No name given'} /> },
          { key: 'type', header: 'Account', cell: (x) => (x.accountType ? humanize(x.accountType) : 'No account') },
          { key: 'source', header: 'Agreed through', cell: (x) => x.source },
          { key: 'since', header: 'Since', mobile: 'subtitle', cell: (x) => formatDate(x.unsubscribedAt ?? x.subscribedAt) },
          { key: 'status', header: 'Status', mobile: 'end', cell: (x) => <StatusBadge status={x.status === 'SUBSCRIBED' ? 'ACTIVE' : 'INACTIVE'} label={humanize(x.status)} /> },
          {
            key: 'action',
            header: 'Action',
            cell: (x) =>
              x.status === 'SUBSCRIBED' ? (
                <Button size="sm" variant="ghost" icon={MailX} loading={busy === x.id} onClick={() => unsubscribe(x)}>
                  Unsubscribe
                </Button>
              ) : (
                <Button size="sm" variant="ghost" icon={MailPlus} onClick={() => setAdding({ email: x.email, name: x.name ?? '', source: '' })}>
                  Subscribe
                </Button>
              ),
          },
        ]}
        caption="News subscribers"
        reloadKey={reloadKey}
      />
      <ActionDialog
        open={Boolean(adding)}
        onClose={() => setAdding(null)}
        title="Add subscriber"
        description="Only add someone who asked for news emails."
        confirmLabel="Subscribe"
        successMessage="Subscribed to news"
        onConfirm={async () => {
          await newsletterService.subscribe(adding);
          reload();
        }}
      >
        <TextField label="Email" type="email" {...field('email')} data-autofocus />
        <TextField label="Name (optional)" {...field('name')} />
        <TextField label="How they agreed" {...field('source')} placeholder="Asked by phone" hint="Kept as the record of their consent" />
      </ActionDialog>
    </>
  );
}
