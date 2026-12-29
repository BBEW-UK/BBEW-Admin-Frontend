'use client';

import { FlaskConical, Save, Send } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useLayoutEffect, useMemo, useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import { ActionDialog } from '@/components/screens/ActionDialog';
import { RecordLoader } from '@/components/screens/RecordScreen';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { SelectField, TextArea, TextField } from '@/components/ui/Field';
import { DefinitionList, Panel } from '@/components/ui/Panel';
import { ErrorState, ListSkeleton } from '@/components/ui/States';
import { errorMessage } from '@/lib/api/errors';
import { formatDateTime, formatInteger, humanize } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { AUDIENCES, campaignsService } from '@/lib/services/marketing';

const people = (n) => `${formatInteger(n)} ${n === 1 ? 'account' : 'accounts'}`;

/** New campaign; `?accounts=id,id` (from the Customers list) starts with those chosen. */
export function CampaignNew() {
  const chosen = (useSearchParams().get('accounts') ?? '').split(',').filter(Boolean);
  return <Editor key={chosen.join()} campaign={{ name: '', subject: '', message: '', audience: chosen.length ? 'CHOSEN' : 'TRADE', accountIds: chosen }} />;
}

/** A draft opens in the editor; a sent campaign is read-only. */
export function CampaignDetail() {
  return (
    <RecordLoader get={campaignsService.get} backHref="/campaigns" backLabel="Back to campaigns" noun="Campaign">
      {(c) => (c.status === 'DRAFT' ? <Editor key={c.id} campaign={c} /> : <Sent campaign={c} />)}
    </RecordLoader>
  );
}

function Sent({ campaign: c }) {
  return (
    <>
      <PageHeader eyebrow="Sent campaign" title={c.name} description={`Sent ${formatDateTime(c.sentAt)}`} />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3">
        <Panel title="Message" className="lg:col-span-2">
          <p className="text-body font-semibold text-fg">{c.subject}</p>
          <p className="mt-3 text-body whitespace-pre-line text-fg">{c.message}</p>
        </Panel>
        <Panel title="Audience">
          <DefinitionList
            columns={1}
            items={[
              { label: 'Sent to', value: people(c.sentTo) },
              { label: 'Audience', value: AUDIENCES.find((a) => a.value === c.audience).label },
            ]}
          />
        </Panel>
      </div>
    </>
  );
}

function Editor({ campaign }) {
  const router = useRouter();
  const { toast } = useToast();
  const [form, setForm] = useState(campaign);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const [confirming, setConfirming] = useState(false);
  useLayoutEffect(() => () => setConfirming(false), []);
  const accounts = useResource(() => campaignsService.accounts(), []);
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const audience = (accounts.data ?? []).filter((a) => (form.audience === 'CHOSEN' ? form.accountIds.includes(a.id) : form.audience === 'ALL' || a.accountType === form.audience));
  const skipped = audience.filter((a) => a.optedOut).length;
  const reach = audience.length - skipped;
  // Chosen on the Customers list, but suspended or closed since: they can't be emailed.
  const missing = accounts.data && form.audience === 'CHOSEN' ? form.accountIds.length - audience.length : 0;

  async function run(key, action, message) {
    setBusy(key);
    setError(null);
    try {
      const result = await action();
      toast({ title: message, tone: 'success' });
      return result;
    } catch (e) {
      setError(errorMessage(e));
      return null;
    } finally {
      setBusy(null);
    }
  }

  async function saveDraft() {
    const saved = await run('draft', () => campaignsService.save(form), 'Draft saved');
    if (saved && !form.id) router.replace(`/campaigns/view?id=${saved.id}`);
  }

  return (
    <>
      <PageHeader
        back={{ href: '/campaigns', label: 'Back to campaigns' }}
        eyebrow="Email campaign"
        title={campaign.id ? campaign.name : 'New campaign'}
        actions={
          <>
            <Button variant="secondary" icon={Save} loading={busy === 'draft'} disabled={Boolean(busy)} onClick={saveDraft}>
              Save draft
            </Button>
            <Button icon={Send} disabled={Boolean(busy) || !reach} onClick={() => setConfirming(true)}>
              Send campaign
            </Button>
          </>
        }
      />
      {error && (
        <p role="alert" className="mb-4 rounded-md border border-danger/40 bg-danger-soft p-3 text-body text-fg">
          {error}
        </p>
      )}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <Panel
          title="Email"
          actions={
            <Button size="sm" variant="ghost" icon={FlaskConical} loading={busy === 'test'} disabled={Boolean(busy)} onClick={() => run('test', () => campaignsService.sendTest(form), 'Test sent to your own email')}>
              Send me a test
            </Button>
          }
        >
          <div className="grid gap-4">
            <TextField label="Campaign name" value={form.name} onChange={(e) => set({ name: e.target.value })} hint="Only staff see this" />
            <TextField label="Subject" value={form.subject} onChange={(e) => set({ subject: e.target.value })} />
            <TextArea label="Message" rows={10} value={form.message} onChange={(e) => set({ message: e.target.value })} hint="An unsubscribe link is added at the end" />
          </div>
        </Panel>
        <Panel title="Who gets it">
          <SelectField label="Audience" value={form.audience} onChange={(e) => set({ audience: e.target.value })} options={AUDIENCES} />
          <p aria-live="polite" className="mt-3 text-body text-muted">
            {accounts.data && (
              <>
                <span className="font-semibold text-fg">{people(reach)}</span> will get this email.
                {skipped > 0 && ` ${people(skipped)} left out: unsubscribed.`}
                {missing > 0 && ` ${people(missing)} left out: suspended, closed or without an email.`}
              </>
            )}
          </p>
          {accounts.error ? (
            <ErrorState error={accounts.error} onRetry={accounts.reload} className="mt-4" />
          ) : (
            form.audience === 'CHOSEN' &&
            (accounts.data ? <AccountPicker accounts={accounts.data} selected={form.accountIds} onChange={(accountIds) => set({ accountIds })} /> : <ListSkeleton rows={4} />)
          )}
        </Panel>
      </div>
      <ActionDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title={`Send to ${people(reach)}?`}
        description="The emails go out straight away and cannot be called back."
        confirmLabel="Send campaign"
        onConfirm={async () => {
          const sent = await campaignsService.send(form);
          toast({ title: `Campaign sent to ${people(sent.sentTo)}`, tone: 'success' });
          router.push('/campaigns?tab=SENT');
        }}
      />
    </>
  );
}

const TYPES = [
  { value: 'ALL', label: 'Trade and Retail' },
  { value: 'TRADE', label: 'Trade' },
  { value: 'RETAIL', label: 'Retail' },
];

function AccountPicker({ accounts, selected, onChange }) {
  const [q, setQ] = useState('');
  const [type, setType] = useState('ALL');
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return accounts.filter((a) => (type === 'ALL' || a.accountType === type) && (!needle || `${a.name} ${a.email}`.toLowerCase().includes(needle)));
  }, [accounts, q, type]);
  const open = shown.filter((a) => !a.optedOut);
  const chosen = open.filter((a) => selected.includes(a.id)).length;
  const all = open.length > 0 && chosen === open.length;
  const toggleAll = () => {
    const ids = open.map((a) => a.id);
    onChange(all ? selected.filter((id) => !ids.includes(id)) : [...new Set([...selected, ...ids])]);
  };
  return (
    <div className="mt-4 flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_11rem]">
        <TextField label="Search accounts" hideLabel type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or email…" />
        <SelectField label="Account type" hideLabel value={type} onChange={(e) => setType(e.target.value)} options={TYPES} />
      </div>
      <Checkbox label={`Select all shown (${open.length})`} checked={all} indeterminate={chosen > 0 && !all} disabled={!open.length} onChange={toggleAll} />
      <ul aria-label="Accounts" className="max-h-96 divide-y divide-border overflow-y-auto rounded-md border border-border px-3">
        {shown.map((a) => (
          <li key={a.id} className="flex items-start justify-between gap-3">
            <Checkbox
              className="min-w-0 flex-1 break-words"
              label={a.name}
              description={a.optedOut ? `${a.email} · unsubscribed` : a.email}
              disabled={a.optedOut}
              checked={selected.includes(a.id) && !a.optedOut}
              onChange={() => onChange(selected.includes(a.id) ? selected.filter((id) => id !== a.id) : [...selected, a.id])}
            />
            <Badge className="mt-2.5" tone={a.accountType === 'TRADE' ? 'primary' : 'neutral'}>
              {humanize(a.accountType)}
            </Badge>
          </li>
        ))}
        {shown.length === 0 && <li className="py-4 text-body text-muted">No accounts match.</li>}
      </ul>
    </div>
  );
}
