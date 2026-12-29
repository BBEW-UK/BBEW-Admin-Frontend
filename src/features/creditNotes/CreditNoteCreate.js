'use client';

import { ArrowLeft, ArrowRight, Check, FileMinus } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import { ProductCell } from '@/components/screens/ProductCell';
import { Button } from '@/components/ui/Button';
import { SelectField } from '@/components/ui/Field';
import { DefinitionList, Panel, Stepper, TotalsList } from '@/components/ui/Panel';
import { EmptyState, Skeleton } from '@/components/ui/States';
import { errorMessage } from '@/lib/api/errors';
import { formatInteger, formatMoney } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { CREDIT_NOTE_FEATURES, CREDIT_REASONS, creditNotesService, SETTLEMENT_LABELS } from '@/lib/services/creditNotes';

const STEPS = ['Select invoice', 'Items and VAT', 'Settlement', 'Review and issue'];

/** Live, the API issues credit notes itself; only the mock has the wizard. */
export function CreditNoteCreate() {
  if (CREDIT_NOTE_FEATURES.manual) return <CreditNoteWizard />;
  return (
    <>
      <PageHeader back={{ href: '/credit-notes', label: 'Back to credit notes' }} title="Create credit note" />
      <EmptyState
        icon={FileMinus}
        title="Credit notes come from refunds"
        description="Refund the order lines that need correcting. The credit note is issued and emailed as soon as the refund succeeds."
        action={<Button href="/refunds/new">Refund an order</Button>}
      />
    </>
  );
}

/** Create credit note, 4-step wizard (design 168). `?invoice=`, `?invoiceNumber=` and `?refund=` pre-fill it. */
function CreditNoteWizard() {
  const params = useSearchParams();
  const router = useRouter();
  const { toast } = useToast();
  const invoices = useResource(() => creditNotesService.creditableInvoices(), []);
  const preset = params.get('invoice') ?? invoices.data?.find((i) => i.number === params.get('invoiceNumber'))?.id ?? '';
  const [chosen, setChosen] = useState(null);
  const invoiceId = chosen ?? preset;
  const refundNumber = params.get('refund');
  const [step, setStep] = useState(0);
  const [reason, setReason] = useState(refundNumber ? 'Goods returned' : CREDIT_REASONS[0]);
  const [quantities, setQuantities] = useState({});
  const [settlement, setSettlement] = useState('REFUND_TO_PAYMENT');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const qKey = JSON.stringify(quantities);
  const preview = useResource(
    () => (invoiceId ? creditNotesService.preview({ invoiceId, lines: Object.entries(JSON.parse(qKey)).map(([productId, quantity]) => ({ productId, quantity })) }) : Promise.resolve(null)),
    [invoiceId, qKey],
  );
  const invoice = preview.data?.invoice;
  const blocker = [!invoiceId && 'Choose the invoice.', preview.data && preview.data.lines.length === 0 && 'Choose at least one line to credit.', null, null][step];

  const issue = async () => {
    setBusy(true);
    setError(null);
    try {
      const note = await creditNotesService.issue({ invoiceId, lines: Object.entries(quantities).map(([productId, quantity]) => ({ productId, quantity })), reason, settlement, refundNumber });
      toast({ title: `Credit note ${note.number} issued`, description: `${formatMoney(note.totalIncVat)} credited against ${note.invoiceNumber}.`, tone: 'success' });
      router.push(`/credit-notes/view?id=${note.id}`);
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow={`Credit notes${refundNumber ? ` · for refund ${refundNumber}` : ''}`}
        title="Create credit note"
        actions={
          <Button variant="ghost" href="/credit-notes">
            Cancel
          </Button>
        }
      />
      <Stepper steps={STEPS} current={step} label="Credit note steps" onStep={(i) => i < step && setStep(i)} className="mb-5" />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:col-span-2">
          {step === 0 && (
            <Panel title="Step 1 · Source invoice" description="One credit note per invoice and reason: duplicates are blocked.">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {invoices.data ? (
                  <SelectField
                    label="Original VAT invoice"
                    value={invoiceId}
                    onChange={(e) => {
                      setChosen(e.target.value);
                      setQuantities({});
                    }}
                    options={[{ value: '', label: 'Choose an invoice…', disabled: true }, ...invoices.data.map((i) => ({ value: i.id, label: `${i.number} · ${i.customer.company ?? i.customer.name} · ${formatMoney(i.totalIncVat)}` }))]}
                  />
                ) : (
                  <Skeleton className="h-11" />
                )}
                <SelectField label="Credit reason" value={reason} onChange={(e) => setReason(e.target.value)} options={CREDIT_REASONS.map((r) => ({ value: r, label: r }))} />
              </div>
            </Panel>
          )}
          {step === 1 && invoice && (
            <Panel title="Step 2 · Lines to credit and UK VAT (20%)">
              <div className="relative overflow-x-auto">
                <table className="w-full min-w-[34rem] text-body">
                  <caption className="sr-only">Invoice lines</caption>
                  <thead className="text-left text-meta text-muted">
                    <tr className="border-b border-border">
                      <th scope="col" className="py-2 pr-3 font-semibold">Item</th>
                      <th scope="col" className="py-2 pr-3 text-right font-semibold">Invoiced</th>
                      <th scope="col" className="py-2 pr-3 text-right font-semibold">Credit qty</th>
                      <th scope="col" className="py-2 text-right font-semibold">Unit ex VAT</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {invoice.lines.map((l) => (
                      <tr key={l.productId}>
                        <td className="py-2 pr-3">
                          <ProductCell name={l.name} sku={l.sku} src={l.imageUrl} />
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums">{formatInteger(l.quantity)}</td>
                        <td className="py-2 pr-3 text-right">
                          <input
                            type="number"
                            min={0}
                            max={l.quantity}
                            inputMode="numeric"
                            aria-label={`Credit quantity of ${l.name}`}
                            value={quantities[l.productId] ?? 0}
                            onChange={(e) => setQuantities((q) => ({ ...q, [l.productId]: Math.min(l.quantity, Math.max(0, Number(e.target.value) || 0)) }))}
                            className="h-11 w-20 rounded-md border border-border-strong bg-field px-2 text-right text-body tabular-nums outline-none focus:border-focus focus:ring-3 focus:ring-focus/25"
                          />
                        </td>
                        <td className="py-2 text-right tabular-nums">{formatMoney(l.unitPriceExVat)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          )}
          {step === 2 && (
            <Panel title="Step 3 · Settlement">
              <SelectField label="How is the credit settled?" value={settlement} onChange={(e) => setSettlement(e.target.value)} options={Object.entries(SETTLEMENT_LABELS).map(([value, label]) => ({ value, label }))} />
              <p className="mt-3 text-caption text-muted">{settlement === 'ACCOUNT_CREDIT' ? 'The credit reduces the Trade account balance (Net 30).' : `Link to a refund${refundNumber ? ` (${refundNumber})` : ''} that returns the money.`}</p>
            </Panel>
          )}
          {step === 3 && invoice && preview.data && (
            <Panel title="Step 4 · Review and issue">
              <DefinitionList
                items={[
                  { label: 'Invoice', value: invoice.number },
                  { label: 'Customer', value: invoice.customer.company ?? invoice.customer.name },
                  { label: 'Reason', value: reason },
                  { label: 'Settlement', value: SETTLEMENT_LABELS[settlement] },
                  { label: 'Lines', value: `${preview.data.lines.length} credited` },
                  { label: 'Refund', value: refundNumber ?? '—' },
                ]}
              />
              <p className="mt-4 text-caption text-muted">Issuing updates VAT records and locks these invoice lines against another credit note for the same reason.</p>
            </Panel>
          )}
          {error && (
            <p role="alert" className="text-body text-danger">
              {error}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button variant="secondary" icon={ArrowLeft} disabled={step === 0} onClick={() => setStep((s) => s - 1)}>
              Back
            </Button>
            <div className="flex items-center gap-3">
              {blocker && <span className="text-caption text-muted">{blocker}</span>}
              {step < STEPS.length - 1 ? (
                <Button icon={ArrowRight} disabled={Boolean(blocker) || (step === 0 && !invoice)} onClick={() => setStep((s) => s + 1)}>
                  Continue
                </Button>
              ) : (
                <Button icon={Check} loading={busy} onClick={issue}>
                  Issue credit note
                </Button>
              )}
            </div>
          </div>
        </div>
        <Panel title="Credit total" className="lg:sticky lg:top-20">
          {preview.data && preview.data.lines.length > 0 ? (
            <TotalsList
              rows={[
                { label: 'Net credit', value: formatMoney(preview.data.subtotalExVat) },
                { label: 'UK VAT adjustment', value: formatMoney(preview.data.vatAmount) },
                { label: 'Gross credit note', value: `−${formatMoney(preview.data.totalIncVat)}`, emphasis: true },
              ]}
            />
          ) : (
            <p className="text-caption text-muted">Choose lines to credit.</p>
          )}
        </Panel>
      </div>
    </>
  );
}
