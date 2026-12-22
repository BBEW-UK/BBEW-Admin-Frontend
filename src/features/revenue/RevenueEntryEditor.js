'use client';

import { Plus, Save, Send, Trash2 } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import { RecordLoader } from '@/components/screens/RecordScreen';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { SelectField, TextArea, TextField } from '@/components/ui/Field';
import { Panel, TotalsList } from '@/components/ui/Panel';
import { Tabs } from '@/components/ui/Tabs';
import { errorMessage } from '@/lib/api/errors';
import { formatMoney } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { REVENUE_SOURCES, revenueEntriesService, VAT_RATES } from '@/lib/services/revenueEntries';

import { TYPE_LABELS } from './RevenueEntriesView';

const ENTRY_TYPES = [
  { value: 'MANUAL', label: 'New manual revenue' },
  { value: 'LINKED_PAYMENT', label: 'Link existing payment' },
  { value: 'CORRECTION', label: 'Revenue correction' },
];

/** Add revenue entry (design 133) and edit a draft (design 134). */
export function RevenueEntryEditor() {
  const id = useSearchParams().get('id');
  if (!id) return <Editor entry={null} />;
  return (
    <RecordLoader get={revenueEntriesService.get} backHref="/revenue-entries" backLabel="Back to revenue entries" noun="Revenue entry">
      {(e) => <Editor key={e.id} entry={e} />}
    </RecordLoader>
  );
}

function Editor({ entry }) {
  const router = useRouter();
  const { toast } = useToast();
  const [type, setType] = useState(entry?.type ?? 'MANUAL');
  const [customerType, setCustomerType] = useState(entry?.customerType ?? 'TRADE');
  const [customerId, setCustomerId] = useState(entry?.customer.id ?? '');
  const [sourceCode, setSourceCode] = useState(entry?.source.code ?? '4010');
  const [recognitionDate, setRecognitionDate] = useState(entry?.recognitionDate.slice(0, 10) ?? '');
  const [inclusive, setInclusive] = useState(false);
  const [lines, setLines] = useState(() => entry?.lines.map((l) => ({ description: l.description, vatRate: l.vatRate, amount: l.net })) ?? [{ description: '', vatRate: '20', amount: '' }]);
  const [paymentMethod, setPaymentMethod] = useState(entry?.paymentMethod ?? 'BANK_TRANSFER');
  const [paymentReference, setPaymentReference] = useState(entry?.paymentReference ?? '');
  const [nonRevenue, setNonRevenue] = useState(entry?.nonRevenue ?? false);
  const [notes, setNotes] = useState(entry?.notes ?? '');
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);

  const parties = useResource(() => (customerType === 'OTHER' ? Promise.resolve([]) : revenueEntriesService.parties(customerType)), [customerType]);
  const linesKey = JSON.stringify(lines);
  const totals = useResource(() => revenueEntriesService.price({ lines: JSON.parse(linesKey), inclusive }), [linesKey, inclusive]);
  const dupe = useResource(() => revenueEntriesService.duplicateCheck(paymentReference), [paymentReference]);
  const setLine = (i, patch) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  const save = async (submit) => {
    setBusy(submit ? 'submit' : 'draft');
    setError(null);
    try {
      if (customerType !== 'OTHER' && !customerId) throw new Error('Choose the customer record.');
      if (lines.some((l) => !l.description.trim() || !Number(l.amount))) throw new Error('Each line needs a description and an amount.');
      const saved = await revenueEntriesService.save({ id: entry?.id, type, customerId, customerType, sourceCode, recognitionDate, inclusive, lines, paymentMethod, paymentReference, nonRevenue, notes }, { submit });
      toast({ title: submit ? `${saved.reference} submitted for approval` : `Draft ${saved.reference} saved`, tone: 'success' });
      router.push(submit ? `/revenue-entries/view?id=${saved.id}` : `/revenue-entries/edit?id=${saved.id}`);
      if (!submit) setBusy(null);
    } catch (e) {
      setError(e instanceof Error && !e.code ? e.message : errorMessage(e));
      setBusy(null);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow={entry ? `Revenue entry ${entry.reference}` : 'Revenue entry'}
        title={entry ? 'Edit revenue entry' : 'Add revenue entry'}
        description="Revenue received outside website orders. A second person approves it before it counts."
        actions={
          <>
            <Button variant="ghost" href="/revenue-entries">
              Cancel
            </Button>
            <Button variant="secondary" icon={Save} loading={busy === 'draft'} disabled={Boolean(busy)} onClick={() => save(false)}>
              Save draft
            </Button>
            <Button icon={Send} loading={busy === 'submit'} disabled={Boolean(busy)} onClick={() => save(true)}>
              Submit for approval
            </Button>
          </>
        }
      />
      <div className="grid items-start gap-4 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:col-span-2">
          <Panel title="1. Entry type">
            <Tabs tabs={ENTRY_TYPES} value={type} onChange={setType} ariaLabel="Entry type" idBase="entry-type" />
          </Panel>
          <Panel title="2. Customer and account" description="Links to an existing BBEW record. Guests are never converted to accounts here.">
            <Tabs
              tabs={Object.entries(TYPE_LABELS).map(([value, label]) => ({ value, label }))}
              value={customerType}
              onChange={(v) => {
                setCustomerType(v);
                setCustomerId('');
              }}
              ariaLabel="Customer type"
              idBase="entry-customer-type"
              className="mb-4"
            />
            <div className="grid gap-4 sm:grid-cols-2">
              {customerType !== 'OTHER' && (
                <SelectField
                  label="Existing record"
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  options={[{ value: '', label: parties.data ? 'Choose…' : 'Loading…', disabled: true }, ...(parties.data ?? []).map((p) => ({ value: p.id, label: `${p.company ?? p.name} (${p.code})` }))]}
                />
              )}
              <SelectField label="Revenue source" value={sourceCode} onChange={(e) => setSourceCode(e.target.value)} options={REVENUE_SOURCES.map((s) => ({ value: s.code, label: `${s.code} · ${s.label}` }))} />
              <TextField label="Recognition date" type="date" value={recognitionDate} onChange={(e) => setRecognitionDate(e.target.value)} hint="Blank: today" />
            </div>
          </Panel>
          <Panel title="3. Lines and VAT" description="Choose the VAT rate on each line; it is never inferred from the customer type.">
            <Tabs
              tabs={[
                { value: 'false', label: 'Amounts exclude VAT' },
                { value: 'true', label: 'Amounts include VAT' },
              ]}
              value={String(inclusive)}
              onChange={(v) => setInclusive(v === 'true')}
              ariaLabel="VAT basis"
              idBase="entry-vat"
              className="mb-4"
            />
            <ul className="flex flex-col gap-3">
              {lines.map((l, i) => (
                <li key={i} className="grid gap-3 rounded-md border border-border p-3 sm:grid-cols-[1fr_10rem_9rem_auto] sm:items-end">
                  <TextField label="Description" value={l.description} onChange={(e) => setLine(i, { description: e.target.value })} />
                  <SelectField label="VAT rate" value={l.vatRate} onChange={(e) => setLine(i, { vatRate: e.target.value })} options={VAT_RATES} />
                  <TextField label="Amount (£)" inputMode="decimal" value={l.amount} onChange={(e) => setLine(i, { amount: e.target.value.replace(/[^\d.]/g, '') })} />
                  <Button variant="ghost" size="icon" icon={Trash2} aria-label={`Remove line ${i + 1}`} disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} />
                </li>
              ))}
            </ul>
            <Button variant="secondary" size="sm" icon={Plus} className="mt-3" onClick={() => setLines((ls) => [...ls, { description: '', vatRate: '20', amount: '' }])}>
              Add line
            </Button>
            <Checkbox className="mt-4" checked={nonRevenue} onChange={(e) => setNonRevenue(e.target.checked)} label="Non-revenue receipt (for example a deposit or retainer): excluded from revenue" />
          </Panel>
          <Panel title="4. Payment">
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                label="Payment method"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                options={[
                  { value: 'BANK_TRANSFER', label: 'UK BACS transfer' },
                  { value: 'CARD_TERMINAL', label: 'Card terminal' },
                  { value: 'CASH', label: 'Cash' },
                  { value: 'CHEQUE', label: 'Cheque' },
                ]}
              />
              <TextField
                label="Payment reference"
                value={paymentReference}
                onChange={(e) => setPaymentReference(e.target.value)}
                hint={paymentReference ? (dupe.data?.clear === false ? `Already used by ${dupe.data.match}` : 'Duplicate check: clear') : 'Bank or card reference'}
                error={dupe.data?.clear === false ? `Already used by ${dupe.data.match}` : undefined}
              />
            </div>
            <TextArea label="Notes" className="mt-4" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Panel>
          {error && (
            <p role="alert" className="text-body text-danger">
              {error}
            </p>
          )}
        </div>
        <Panel title="Entry total" className="lg:sticky lg:top-20">
          {totals.data && (
            <TotalsList
              rows={[
                { label: 'Net revenue', value: formatMoney(totals.data.net) },
                { label: 'VAT', value: formatMoney(totals.data.vat) },
                { label: 'Gross total', value: formatMoney(totals.data.gross), emphasis: true },
              ]}
            />
          )}
          {nonRevenue && <p className="mt-3 text-caption text-muted">Marked as non-revenue: it won’t count in revenue reports.</p>}
        </Panel>
      </div>
    </>
  );
}
