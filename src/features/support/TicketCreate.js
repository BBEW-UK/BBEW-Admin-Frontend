'use client';

import { Send } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import { customerTypeOptions } from '@/components/screens/cells';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { SelectField, TextArea, TextField } from '@/components/ui/Field';
import { Panel } from '@/components/ui/Panel';
import { errorMessage } from '@/lib/api/errors';
import { useResource } from '@/lib/hooks/useResource';
import { CHANNELS, PRIORITIES, supportService } from '@/lib/services/support';

import { CHANNEL_LABELS, PRIORITY_LABELS, SupportNav } from './shared';

/** Create a ticket on behalf of a customer, design 177. */
export function TicketCreate() {
  const router = useRouter();
  const { toast } = useToast();
  const [form, setForm] = useState({ customerType: 'TRADE', customerId: '', email: '', categoryId: '', subcategory: '', priority: 'NORMAL', channel: 'PHONE', orderNumber: '', quotationNumber: '', agent: '', subject: '', description: '' });
  const [notify, setNotify] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const parties = useResource(() => supportService.parties(form.customerType), [form.customerType]);
  const records = useResource(() => (form.customerId ? supportService.customerRecords(form.customerId) : Promise.resolve({ orders: [], quotations: [] })), [form.customerId]);
  const categories = useResource(() => supportService.activeCategories(), []);
  const agents = useResource(() => supportService.workload(), []);
  const duplicate = useResource(() => supportService.duplicateFor(form.orderNumber), [form.orderNumber]);
  const category = (categories.data ?? []).find((c) => c.id === form.categoryId);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const t = await supportService.create({ ...form, categoryId: form.categoryId || categories.data?.[0]?.id }, { notify });
      toast({ title: `${t.number} created`, description: notify ? 'The customer has been emailed.' : undefined, tone: 'success' });
      router.push(`/support/tickets/view?id=${t.id}`);
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <>
      <SupportNav />
      <PageHeader
        eyebrow="Support"
        title="Create ticket for a customer"
        description="Log a request received by phone, at the trade counter or by email, and link it to the customer's records."
        actions={
          <Button icon={Send} loading={busy} onClick={submit}>
            {notify ? 'Create and notify' : 'Create ticket'}
          </Button>
        }
      />
      {error && (
        <p role="alert" className="mb-4 rounded-md border border-danger/40 bg-danger-soft p-3 text-body text-fg">
          {error}
        </p>
      )}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <Panel title="Customer">
          <div className="grid gap-4">
            <SelectField label="Customer type" value={form.customerType} onChange={(e) => set({ customerType: e.target.value, customerId: '', email: '', orderNumber: '', quotationNumber: '' })} options={customerTypeOptions.filter((o) => o.value !== 'ALL')} />
            <SelectField
              label="Customer"
              value={form.customerId}
              onChange={(e) => {
                const p = parties.data?.find((x) => x.id === e.target.value);
                set({ customerId: e.target.value, email: p?.email ?? '', orderNumber: '', quotationNumber: '' });
              }}
              options={[{ value: '', label: 'Choose a customer' }, ...(parties.data ?? []).map((p) => ({ value: p.id, label: `${p.company ?? p.name} (${p.code})` }))]}
            />
            <TextField label="Customer email" type="email" value={form.email} onChange={(e) => set({ email: e.target.value })} />
            <SelectField label="Received by" value={form.channel} onChange={(e) => set({ channel: e.target.value })} options={CHANNELS.map((c) => ({ value: c, label: CHANNEL_LABELS[c] }))} />
          </div>
        </Panel>
        <Panel title="Category and linked records">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <SelectField
              label="Category"
              value={form.categoryId}
              onChange={(e) => set({ categoryId: e.target.value, subcategory: '' })}
              options={[{ value: '', label: 'Choose a category' }, ...(categories.data ?? []).map((c) => ({ value: c.id, label: c.name }))]}
            />
            <SelectField label="Subcategory" value={form.subcategory} onChange={(e) => set({ subcategory: e.target.value })} options={[{ value: '', label: category ? 'Choose' : 'Choose a category first' }, ...(category?.subcategories ?? []).map((x) => ({ value: x, label: x }))]} />
            <SelectField label="Priority" value={form.priority} onChange={(e) => set({ priority: e.target.value })} options={PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABELS[p] }))} />
            <SelectField label="Assign to" value={form.agent} onChange={(e) => set({ agent: e.target.value })} options={[{ value: '', label: 'Leave unassigned' }, ...(agents.data ?? []).filter((a) => a.availability !== 'OUT_OF_OFFICE').map((a) => ({ value: a.name, label: `${a.name} (${a.active} active)` }))]} />
            <SelectField
              label="Related order and invoice"
              value={form.orderNumber}
              onChange={(e) => set({ orderNumber: e.target.value })}
              options={[{ value: '', label: form.customerId ? 'None' : 'Choose a customer first' }, ...(records.data?.orders ?? []).map((o) => ({ value: o.orderNumber, label: `${o.orderNumber}${o.invoiceNumber ? ` · ${o.invoiceNumber}` : ''}` }))]}
            />
            <SelectField label="Related quotation" value={form.quotationNumber} onChange={(e) => set({ quotationNumber: e.target.value })} options={[{ value: '', label: 'None' }, ...(records.data?.quotations ?? []).map((q) => ({ value: q.number, label: q.number }))]} />
          </div>
          {duplicate.data && (
            <p className="mt-4 rounded-md border border-warning/40 bg-warning-soft p-3 text-body text-fg">
              An open ticket already exists for {form.orderNumber}:{' '}
              <Link href={`/support/tickets/view?id=${duplicate.data.id}`} className="underline underline-offset-2">
                {duplicate.data.number}
              </Link>
              . Consider adding to it instead.
            </p>
          )}
        </Panel>
        <Panel title="Request" className="lg:col-span-2">
          <div className="grid gap-4">
            <TextField label="Subject" value={form.subject} onChange={(e) => set({ subject: e.target.value })} />
            <TextArea label="Description" rows={5} value={form.description} onChange={(e) => set({ description: e.target.value })} placeholder="What the customer asked for, in their words where possible." />
            <Checkbox checked={notify} onChange={(e) => setNotify(e.target.checked)} label="Email the customer when the ticket is created" />
          </div>
        </Panel>
      </div>
    </>
  );
}
