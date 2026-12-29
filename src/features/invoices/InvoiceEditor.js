'use client';

import { Save, Send } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import { ProductLinesEditor } from '@/components/screens/ProductLinesEditor';
import { RecordLoader } from '@/components/screens/RecordScreen';
import { Button } from '@/components/ui/Button';
import { SelectField, TextField } from '@/components/ui/Field';
import { Panel, TotalsList } from '@/components/ui/Panel';
import { ErrorState, Skeleton } from '@/components/ui/States';
import { ApiNotAvailableError, errorMessage } from '@/lib/api/errors';
import { formatMoney } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { invoicesService } from '@/lib/services/invoices';

/** Create or edit a draft invoice, design 154. Issued invoices are never edited. */
export function InvoiceEditor() {
  const id = useSearchParams().get('id');
  if (!id) return <Editor invoice={null} />;
  return (
    <RecordLoader get={invoicesService.get} backHref="/invoices" backLabel="Back to invoices" noun="Invoice">
      {(i) => <Editor key={i.id} invoice={i} />}
    </RecordLoader>
  );
}

function Editor({ invoice }) {
  const router = useRouter();
  const { toast } = useToast();
  const [customerId, setCustomerId] = useState(invoice?.customer.id ?? '');
  const [lines, setLines] = useState(() => (invoice?.lines ?? []).map((l) => ({ productId: l.productId, quantity: l.quantity })));
  const [delivery, setDelivery] = useState(invoice?.deliveryExVat ?? '0.00');
  const [po, setPo] = useState(invoice?.poReference ?? '');
  const [dueDays, setDueDays] = useState('30');
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);

  const parties = useResource(() => invoicesService.parties(), []);
  const linesKey = JSON.stringify(lines);
  const totals = useResource(() => (lines.length ? invoicesService.quote({ lines: JSON.parse(linesKey), deliveryExVat: delivery }) : Promise.resolve(null)), [linesKey, delivery]);
  const lineTotals = Object.fromEntries((totals.data?.lines ?? []).map((l) => [l.productId, l.lineTotalExVat]));

  // Live mode: the API issues invoices itself when an order is paid.
  if (parties.error instanceof ApiNotAvailableError) {
    return (
      <>
        <PageHeader back={{ href: '/invoices', label: 'Back to invoices' }} title="Create draft invoice" description="Invoices are issued automatically when an order is paid." />
        <ErrorState error={parties.error} />
      </>
    );
  }

  if (invoice && invoice.status !== 'DRAFT') {
    return <p className="text-caption text-muted">Issued invoices cannot be edited. Raise a credit note instead.</p>;
  }

  const save = async (issue) => {
    setBusy(issue ? 'issue' : 'draft');
    setError(null);
    try {
      const saved = await invoicesService.saveDraft({ id: invoice?.id, customerId, lines, deliveryExVat: delivery, poReference: po, dueDays: Number(dueDays) });
      if (issue) {
        await invoicesService.issue(saved.id);
        toast({ title: `Invoice ${saved.number} issued`, tone: 'success' });
        router.push(`/invoices/view?id=${saved.id}`);
      } else {
        toast({ title: 'Draft saved', description: saved.number, tone: 'success' });
        if (!invoice) router.replace(`/invoices/edit?id=${saved.id}`);
        setBusy(null);
      }
    } catch (e) {
      setError(errorMessage(e));
      setBusy(null);
    }
  };
  const ready = customerId && lines.length > 0;

  return (
    <>
      <PageHeader
        eyebrow={invoice ? `Draft ${invoice.number}` : 'New draft'}
        title={invoice ? 'Edit draft invoice' : 'Create draft invoice'}
        description="Manual UK VAT invoice for a Trade account or customer. Drafts can change; once issued, an invoice is corrected only by a credit note."
        actions={
          <>
            <Button variant="ghost" href="/invoices">
              Cancel
            </Button>
            <Button variant="secondary" icon={Save} loading={busy === 'draft'} disabled={!ready || Boolean(busy)} onClick={() => save(false)}>
              Save draft
            </Button>
            <Button icon={Send} loading={busy === 'issue'} disabled={!ready || Boolean(busy)} onClick={() => save(true)}>
              Issue invoice
            </Button>
          </>
        }
      />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:col-span-2">
          <Panel title="Customer and terms">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {parties.data ? (
                <SelectField
                  label="Bill to"
                  className="sm:col-span-2"
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  options={[{ value: '', label: 'Choose a customer…', disabled: true }, ...parties.data.map((p) => ({ value: p.id, label: `${p.company ?? p.name} (${p.code})` }))]}
                />
              ) : (
                <Skeleton className="h-11 sm:col-span-2" />
              )}
              <TextField label="Purchase order reference" value={po} onChange={(e) => setPo(e.target.value)} />
              <SelectField
                label="Payment terms"
                value={dueDays}
                onChange={(e) => setDueDays(e.target.value)}
                options={[
                  { value: '0', label: 'Due on receipt' },
                  { value: '14', label: 'Net 14' },
                  { value: '30', label: 'Net 30 (Trade)' },
                  { value: '60', label: 'Net 60' },
                ]}
              />
              <SelectField
                label="Delivery charge"
                value={delivery}
                onChange={(e) => setDelivery(e.target.value)}
                options={[
                  { value: '0.00', label: 'None' },
                  { value: '10.00', label: '£10.00 ex VAT (courier)' },
                  { value: '45.00', label: '£45.00 ex VAT (pallet)' },
                ]}
              />
            </div>
          </Panel>
          <Panel title="Invoice lines" description="Trade prices apply.">
            <ProductLinesEditor value={lines} onChange={setLines} searchProducts={invoicesService.products} priceKey="tradePriceExVat" lineTotals={lineTotals} />
          </Panel>
          {error && (
            <p role="alert" className="text-body text-danger">
              {error}
            </p>
          )}
        </div>
        <Panel title="Invoice total" className="lg:sticky lg:top-20">
          {totals.data ? (
            <TotalsList
              rows={[
                { label: 'Subtotal ex VAT', value: formatMoney(totals.data.subtotalExVat) },
                { label: 'Delivery ex VAT', value: formatMoney(totals.data.deliveryExVat) },
                { label: 'VAT at 20%', value: formatMoney(totals.data.vatAmount) },
                { label: 'Total inc VAT', value: formatMoney(totals.data.totalIncVat), emphasis: true },
              ]}
            />
          ) : (
            <p className="text-caption text-muted">Add lines to see totals.</p>
          )}
        </Panel>
      </div>
    </>
  );
}
