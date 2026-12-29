'use client';

import { Eye, Save, Send } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useLayoutEffect, useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import { RecordLoader } from '@/components/screens/RecordScreen';
import { Button } from '@/components/ui/Button';
import { SelectField, TextArea, TextField } from '@/components/ui/Field';
import { DefinitionList, Panel, TotalsList } from '@/components/ui/Panel';
import { ErrorState, Skeleton } from '@/components/ui/States';
import { ApiNotAvailableError, errorMessage } from '@/lib/api/errors';
import { formatDate, formatMoney } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { APPROVAL_DISCOUNT_LIMIT, DEFAULT_VALIDITY_DAYS, quotationsService } from '@/lib/services/quotations';

import { QuotationLines } from './QuotationLines';
import { QuotationPreviewDialog } from './QuotationPreview';

const DELIVERY = [
  { value: '0.00', label: 'Free delivery / collection' },
  { value: '10.00', label: 'Next-day courier (£10.00 ex VAT)' },
  { value: '45.00', label: 'Pallet courier (£45.00 ex VAT)' },
];
const PRICE = /^\d+(\.\d{1,4})?$/;
const toDateInput = (iso) => (iso ? iso.slice(0, 10) : '');

/** Prepare a quote (design 96): start one for a Trade account, or price a request (`?id=`). */
export function QuotationEditor() {
  const id = useSearchParams().get('id');
  if (!id) return <Editor quotation={null} />;
  return (
    <RecordLoader get={quotationsService.get} backHref="/quotations" backLabel="Back to quotations" noun="Quote">
      {(q) => <Editor key={q.id} quotation={q} />}
    </RecordLoader>
  );
}

function Editor({ quotation: q }) {
  const router = useRouter();
  const { toast } = useToast();
  const [customerId, setCustomerId] = useState(q?.customer.id ?? '');
  const [lines, setLines] = useState(() =>
    (q?.lines ?? []).map(({ productId, sku, name, quantity, requestedQuantity, unitPriceExVat, discountPercent }) => ({ productId, sku, name, quantity, requestedQuantity, unitPriceExVat: unitPriceExVat ?? '', discountPercent: discountPercent ?? 0 })),
  );
  // Blank means the default validity, set by the server: no clock reads during render.
  const [validUntil, setValidUntil] = useState(toDateInput(q?.validUntil));
  const [projectName, setProjectName] = useState(q?.projectName ?? '');
  const [delivery, setDelivery] = useState(q?.deliveryExVat && DELIVERY.some((d) => d.value === q.deliveryExVat) ? q.deliveryExVat : '0.00');
  const [note, setNote] = useState('');
  const [internalNote, setInternalNote] = useState('');
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const [preview, setPreview] = useState(false);
  useLayoutEffect(() => () => setPreview(false), []);

  const parties = useResource(() => (q ? Promise.resolve(null) : quotationsService.parties()), [q?.id]);
  const party = q?.customer ?? parties.data?.find((p) => p.id === customerId) ?? null;
  const linesKey = JSON.stringify(lines);
  const priced = useResource(
    () => (party && lines.length ? quotationsService.price({ customerType: party.type, accountId: party.id, lines: JSON.parse(linesKey), deliveryExVat: delivery }) : Promise.resolve(null)),
    [party?.id, linesKey, delivery],
  );

  async function save(then) {
    setBusy(then);
    setError(null);
    try {
      if (then === 'send' && lines.some((l) => !PRICE.test(String(l.unitPriceExVat)))) throw new Error('Enter a unit price ex VAT for every line, like 12.50.');
      // Drafts are mock-only: in live mode this says the API is not built, before anything is created.
      if (then === 'draft' && !quotationsService.features.drafts) await quotationsService.saveDraft({});
      const base = q ?? (await quotationsService.start({ accountId: customerId, lines, projectName }));
      if (then === 'draft') {
        const saved = await quotationsService.saveDraft({ id: base.id, lines, deliveryExVat: delivery, projectName });
        toast({ title: 'Draft saved', description: saved.number, tone: 'success' });
        if (!q) router.replace(`/quotations/edit?id=${saved.id}`);
        setBusy(null);
        return;
      }
      const sent = await quotationsService.issue(base.id, { lines, deliveryExVat: delivery, validUntil: validUntil ? new Date(validUntil).toISOString() : null, note: note.trim() || null, internalNote: internalNote.trim() || null });
      toast(
        sent.pendingApproval
          ? { title: 'Held for approval', description: `A discount above ${APPROVAL_DISCOUNT_LIMIT}% needs sign-off before it is sent.`, tone: 'info' }
          : { title: `Version ${sent.version} sent`, description: `${sent.customer.company ?? sent.customer.name} is emailed the prices.`, tone: 'success' },
      );
      router.push(`/quotations/view?id=${sent.id}`);
    } catch (e) {
      setError(errorMessage(e));
      setBusy(null);
    }
  }

  if (!q && parties.error instanceof ApiNotAvailableError) {
    return (
      <>
        <PageHeader back={{ href: '/quotations', label: 'Back to quotations' }} eyebrow="New quote" title="Prepare quotation" />
        <ErrorState error={parties.error} />
      </>
    );
  }

  const ready = Boolean(party) && lines.length > 0;
  const hasTotals = Boolean(priced.data?.totalIncVat);
  const draftForPreview = ready && hasTotals ? { ...(q ?? { number: 'Draft', version: 1 }), customer: party, lines: priced.data.lines, ...priced.data, validUntil: validUntil ? new Date(validUntil).toISOString() : null, projectName } : null;

  return (
    <>
      <PageHeader
        back={{ href: q ? `/quotations/view?id=${q.id}` : '/quotations', label: q ? `Back to ${q.number}` : 'Back to quotations' }}
        eyebrow={q ? `${q.number} · requested ${formatDate(q.createdAt)}` : 'New quote for a Trade account'}
        title="Prepare quotation"
        description="Quoted prices, quantities, delivery and validity. Each version you send is kept, and catalogue and account prices stay unchanged."
        actions={
          <>
            <Button variant="secondary" icon={Eye} disabled={!draftForPreview} onClick={() => setPreview(true)}>
              Preview PDF
            </Button>
            <Button variant="secondary" icon={Save} loading={busy === 'draft'} disabled={!ready || Boolean(busy)} onClick={() => save('draft')}>
              Save draft
            </Button>
            <Button icon={Send} loading={busy === 'send'} disabled={!ready || Boolean(busy)} onClick={() => save('send')}>
              {priced.data?.needsApproval ? 'Submit for approval' : 'Send to customer'}
            </Button>
          </>
        }
      />
      {q?.requestMessage && (
        <p className="mb-4 rounded-md border border-border bg-surface-2 p-3 text-body text-fg">
          <span className="text-muted">Customer request: </span>
          {q.requestMessage}
        </p>
      )}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:col-span-2">
          <Panel title="1. Trade account" description={q ? 'The account that asked for this quote.' : 'Quotes are for approved, active Trade accounts only.'}>
            {q ? null : parties.data ? (
              <SelectField
                label="Trade account"
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                options={[{ value: '', label: 'Choose a Trade account…', disabled: true }, ...parties.data.map((p) => ({ value: p.id, label: [p.company ?? p.name, p.code].filter(Boolean).join(' · ') }))]}
              />
            ) : parties.error ? (
              <p className="text-body text-danger">{errorMessage(parties.error)}</p>
            ) : (
              <Skeleton className="h-11" />
            )}
            {party && (
              <DefinitionList
                className={q ? undefined : 'mt-4'}
                items={[
                  { label: 'Account', value: [party.company, party.name].filter(Boolean).join(' · ') },
                  party.email && { label: 'Email', value: party.email },
                  party.code && { label: 'Reference', value: party.code },
                ].filter(Boolean)}
              />
            )}
          </Panel>
          <Panel title="2. Validity and delivery">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <TextField label="Valid until" type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} hint={`Blank: ${DEFAULT_VALIDITY_DAYS} days from sending`} />
              <SelectField label="Delivery" value={delivery} onChange={(e) => setDelivery(e.target.value)} options={DELIVERY} />
              <TextField label="Project name" value={projectName} onChange={(e) => setProjectName(e.target.value)} placeholder="Optional" />
            </div>
          </Panel>
          <Panel title="3. Products and pricing" description="Requested quantities and the account's own price stay visible beside your quoted price.">
            {party ? <QuotationLines value={lines} onChange={setLines} priced={priced.data?.lines} customerType={party.type} /> : <p className="text-caption text-muted">Choose the Trade account first.</p>}
          </Panel>
          <Panel title="4. Notes">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <TextArea label="Note to the customer (optional)" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Prices include next-day delivery to site." />
              <TextArea label="Internal note (optional)" rows={3} value={internalNote} onChange={(e) => setInternalNote(e.target.value)} placeholder="Margin checked against supplier price list." />
            </div>
          </Panel>
          {error && (
            <p role="alert" className="text-body text-danger">
              {error}
            </p>
          )}
        </div>
        <Panel title="Quote total" className="lg:sticky lg:top-20">
          {hasTotals ? (
            <>
              <TotalsList
                rows={[
                  { label: 'Subtotal ex VAT', value: formatMoney(priced.data.subtotalExVat) },
                  { label: 'Line discounts', value: `−${formatMoney(priced.data.discountExVat)}`, tone: 'success' },
                  { label: 'Delivery ex VAT', value: formatMoney(priced.data.deliveryExVat) },
                  { label: 'UK VAT', value: formatMoney(priced.data.vatAmount) },
                  { label: 'Total inc VAT', value: formatMoney(priced.data.totalIncVat), emphasis: true },
                ]}
              />
              {priced.data.needsApproval && (
                <p className="mt-3 rounded-md bg-warning-soft p-3 text-body text-fg">A line discount above {APPROVAL_DISCOUNT_LIMIT}% needs approval before the quote can be sent.</p>
              )}
            </>
          ) : (
            <p className="text-caption text-muted">{lines.length ? 'Totals and VAT are worked out by BBEW when you send the version.' : 'Add products to see totals.'}</p>
          )}
        </Panel>
      </div>
      {draftForPreview && <QuotationPreviewDialog open={preview} onClose={() => setPreview(false)} quotation={draftForPreview} />}
    </>
  );
}
