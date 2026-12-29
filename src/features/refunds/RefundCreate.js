'use client';

import { RotateCcw, ShieldCheck } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import { ActionDialog, useDialogs } from '@/components/screens/ActionDialog';
import { ProductCell } from '@/components/screens/ProductCell';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { SelectField, TextArea, TextField } from '@/components/ui/Field';
import { DefinitionList, Panel, TotalsList } from '@/components/ui/Panel';
import { ErrorState, Skeleton } from '@/components/ui/States';
import { Tabs } from '@/components/ui/Tabs';
import { formatInteger, formatMoney, humanize } from '@/lib/format';
import { useIdempotencyKey } from '@/lib/hooks/useIdempotencyKey';
import { useResource } from '@/lib/hooks/useResource';
import { ordersService } from '@/lib/services/orders';
import { REFUND_FEATURES, refundsService } from '@/lib/services/refunds';

const REASONS = ['Goods returned', 'Damaged in transit', 'Price adjustment', 'Late delivery goodwill', 'Duplicate charge', 'Order cancelled', 'Other'];
const MAX_REASON = 500;

const TYPES = [
  { value: 'ITEMS', label: 'By item' },
  { value: 'FULL', label: 'Everything left' },
  // The API refunds whole units only; a typed amount (design 165) is mock only.
  ...(REFUND_FEATURES.customAmount ? [{ value: 'AMOUNT', label: 'Custom amount' }] : []),
];

/**
 * Create a refund (design 165): whole units of order lines and/or the delivery charge, as
 * the API takes them. Live, the money goes back at once; the mock adds the designs'
 * finance approval. `?order=` and `?return=` pre-fill it.
 */
export function RefundCreate() {
  const params = useSearchParams();
  const orders = useResource(() => ordersService.list({ filters: { paymentStatus: 'PAID' } }), []);
  const [orderId, setOrderId] = useState(params.get('order') ?? '');
  const returnNumber = params.get('return');
  const [key, setKey] = useState(0);

  const options = (orders.data ?? []).filter((o) => o.refundStatus !== 'REFUNDED').map((o) => ({ value: o.id, label: `#${o.orderNumber} · ${o.customer.company ?? o.customer.name} · ${formatMoney(o.totalIncVat)}` }));
  // A linked order that is not in the list (older, or cancelled) still needs an option.
  if (orders.data && orderId && !options.some((o) => o.value === orderId)) options.unshift({ value: orderId, label: 'Order from the link' });

  const picker = (
    <Panel title="Order">
      {orders.error ? (
        <ErrorState error={orders.error} onRetry={orders.reload} />
      ) : orders.data ? (
        <SelectField label="Paid order" value={orderId} onChange={(e) => setOrderId(e.target.value)} options={[{ value: '', label: 'Choose a paid order…', disabled: true }, ...options]} />
      ) : (
        <Skeleton className="h-11" />
      )}
    </Panel>
  );

  // Remounted per order, and after a refund, so choices never carry over.
  return <RefundForm key={`${orderId}-${key}`} orderId={orderId} returnNumber={returnNumber} picker={picker} onDone={() => setKey((k) => k + 1)} />;
}

function RefundForm({ orderId, returnNumber, picker, onDone }) {
  const router = useRouter();
  const { toast } = useToast();
  const dialogs = useDialogs();
  const { keyFor, done } = useIdempotencyKey();
  const [type, setType] = useState('ITEMS');
  const [quantities, setQuantities] = useState({});
  const [includeDelivery, setIncludeDelivery] = useState(false);
  const [net, setNet] = useState('');
  const [deduction, setDeduction] = useState('0.00');
  const [reason, setReason] = useState(REASONS[0]);
  const [note, setNote] = useState('');

  const source = useResource(() => (orderId ? refundsService.refundable(orderId) : Promise.resolve(null)), [orderId]);
  const order = source.data?.order ?? null;
  const refundable = source.data?.refundable ?? null;
  const calc = useResource(
    () => (order && type === 'AMOUNT' && net ? refundsService.calculate({ netExVat: net, deductionExVat: deduction, orderTotal: order.totalIncVat }) : Promise.resolve(null)),
    [order?.id, type, net, deduction],
  );

  const full = type === 'FULL';
  const lines = (refundable?.lines ?? [])
    .map((l) => ({ lineNumber: l.lineNumber, quantity: full ? l.refundableQuantity : (quantities[l.lineNumber] ?? 0) }))
    .filter((l) => l.quantity > 0);
  const delivery = Boolean(refundable?.delivery.refundable) && (full || includeDelivery);
  const units = lines.reduce((n, l) => n + l.quantity, 0);
  const nothingLeft = Boolean(refundable) && !refundable.delivery.refundable && refundable.lines.every((l) => l.refundableQuantity === 0);
  const ready = type === 'AMOUNT' ? Boolean(calc.data) && calc.data.grossIncVat !== '0.00' && !calc.data.exceedsOrder : lines.length > 0 || delivery;
  const fullReason = [reason, note.trim()].filter(Boolean).join(': ').slice(0, MAX_REASON);
  const what = [units > 0 && `${formatInteger(units)} ${units === 1 ? 'unit' : 'units'}`, delivery && 'the delivery charge'].filter(Boolean).join(' and ');

  const submit = async () => {
    const request = { orderId, reason: fullReason, ...(type === 'AMOUNT' ? { customAmount: calc.data.grossIncVat } : { lines, includeDelivery: delivery }) };
    const refund = await refundsService.create({ ...request, returnNumber, idempotencyKey: keyFor(request) });
    done();
    if (REFUND_FEATURES.approval) {
      toast({ title: `Refund ${refund.number} created`, description: 'It needs finance approval before payout.', tone: 'success' });
    } else if (refund.status === 'SUCCEEDED') {
      toast({ title: `${formatMoney(refund.amount)} refunded`, description: refund.creditNoteNumber ? `Credit note ${refund.creditNoteNumber} issued.` : undefined, tone: 'success' });
    } else if (refund.status === 'PENDING') {
      toast({ title: `Refund of ${formatMoney(refund.amount)} is pending`, description: 'The provider has not finished it yet.', tone: 'warning' });
    } else {
      toast({ title: 'The refund failed', description: refund.failureReason ?? undefined, tone: 'danger' });
    }
    router.push(`/refunds/view?id=${refund.id}`);
    onDone();
  };

  return (
    <>
      <PageHeader
        eyebrow={`Refund management${returnNumber ? ` · ${returnNumber}` : ''}`}
        title="Create refund"
        description={
          REFUND_FEATURES.approval
            ? 'Creating a refund does not restock inventory. A finance approver signs it off before any money moves.'
            : 'The money goes back to the customer’s original payment straight away. Refunds never restock inventory.'
        }
        actions={
          <>
            <Button variant="ghost" href="/refunds">
              Cancel
            </Button>
            <Button icon={REFUND_FEATURES.approval ? ShieldCheck : RotateCcw} disabled={!ready} onClick={() => dialogs.open('confirm')}>
              {REFUND_FEATURES.approval ? 'Submit for approval' : 'Refund'}
            </Button>
          </>
        }
      />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
          {picker}
          {source.error && <ErrorState error={source.error} onRetry={source.reload} />}
          {orderId && !source.data && !source.error && <Skeleton className="h-64" />}
          {source.data && !refundable && <p className="rounded-md border border-border bg-surface p-4 text-body text-muted">This order has no successful payment, so there is nothing to refund.</p>}
          {nothingLeft && <p className="rounded-md border border-border bg-surface p-4 text-body text-muted">Everything on this order has already been refunded.</p>}
          {refundable && !nothingLeft && (
            <>
              <Panel title="What to refund">
                <Tabs tabs={TYPES} value={type} onChange={setType} ariaLabel="Refund type" idBase="refund-type" className="mb-4" />
                {type === 'ITEMS' && (
                  <>
                    <LinesTable lines={refundable.lines} quantities={quantities} onChange={(lineNumber, quantity) => setQuantities((q) => ({ ...q, [lineNumber]: quantity }))} />
                    {refundable.delivery.refundable && (
                      <Checkbox
                        className="mt-3"
                        label="Refund the delivery charge"
                        description={`${formatMoney(refundable.delivery.net)} + ${formatMoney(refundable.delivery.vat)} VAT`}
                        checked={includeDelivery}
                        onChange={(e) => setIncludeDelivery(e.target.checked)}
                      />
                    )}
                  </>
                )}
                {full && <p className="text-caption text-muted">Every unit not refunded yet{refundable.delivery.refundable ? ', and the delivery charge' : ''}: {formatMoney(refundable.remainingAmount)}.</p>}
                {type === 'AMOUNT' && (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <TextField label="Refund net amount ex VAT (£)" inputMode="decimal" value={net} onChange={(e) => setNet(e.target.value.replace(/[^\d.]/g, ''))} placeholder="120.00" />
                    <TextField label="Restocking or deduction ex VAT (£)" inputMode="decimal" value={deduction} onChange={(e) => setDeduction(e.target.value.replace(/[^\d.]/g, ''))} />
                  </div>
                )}
              </Panel>
              <Panel title="Reason" description="Printed on the credit note">
                <SelectField label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} options={REASONS.map((r) => ({ value: r, label: r }))} />
                <TextArea label="Details (optional)" className="mt-4" rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={400} />
              </Panel>
            </>
          )}
        </div>
        <Panel title="Refund summary" className="lg:sticky lg:top-20">
          {order && (
            <DefinitionList
              columns={1}
              className="mb-4"
              items={[
                { label: 'Customer', value: order.customer.company ?? order.customer.name },
                { label: 'Order total', value: formatMoney(order.totalIncVat) },
                { label: 'Paid by', value: order.paymentMethod ? humanize(order.paymentMethod) : '—' },
                { label: 'Invoice', value: order.invoiceNumber ?? '—' },
                ...(refundable ? [{ label: 'Still refundable', value: formatMoney(refundable.remainingAmount) }] : []),
              ]}
            />
          )}
          {type === 'AMOUNT' && calc.data ? (
            <TotalsList
              rows={[
                { label: 'Net ex VAT (after deduction)', value: formatMoney(calc.data.netExVat) },
                { label: 'UK VAT (20%)', value: formatMoney(calc.data.vatAmount) },
                { label: 'Gross refund', value: formatMoney(calc.data.grossIncVat), emphasis: true, tone: calc.data.exceedsOrder ? 'danger' : undefined },
              ]}
            />
          ) : full && refundable ? (
            <TotalsList rows={[{ label: 'Refund inc VAT', value: formatMoney(refundable.remainingAmount), emphasis: true }]} />
          ) : what ? (
            <p className="text-body text-fg">
              Refunding {what}.<span className="mt-1 block text-caption text-muted">The exact amount, with each unit’s share of discounts and VAT, is worked out by the server when you confirm.</span>
            </p>
          ) : (
            <p className="text-caption text-muted">Choose the order and what to refund.</p>
          )}
        </Panel>
      </div>

      <ActionDialog
        open={dialogs.is('confirm')}
        onClose={dialogs.close}
        title={order ? `Refund order #${order.orderNumber}` : 'Refund'}
        description={
          type === 'AMOUNT'
            ? `Refunds ${formatMoney(calc.data?.grossIncVat)}.`
            : `Refunds ${what}${full && refundable ? ` (${formatMoney(refundable.remainingAmount)})` : ''}. ${REFUND_FEATURES.approval ? 'Finance approves it before any money moves.' : 'The money is sent back at once and this cannot be undone.'}`
        }
        confirmLabel={REFUND_FEATURES.approval ? 'Submit for approval' : 'Refund now'}
        tone={REFUND_FEATURES.approval ? 'primary' : 'danger'}
        onConfirm={submit}
      />
    </>
  );
}

function LinesTable({ lines, quantities, onChange }) {
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full text-body sm:min-w-[34rem]">
        <caption className="sr-only">Order lines to refund</caption>
        <thead className="text-left text-meta text-muted">
          <tr className="border-b border-border">
            <th scope="col" className="py-2 pr-3 font-semibold">Item</th>
            <th scope="col" className="hidden py-2 pr-3 text-right font-semibold sm:table-cell">Ordered</th>
            <th scope="col" className="py-2 pr-3 text-right font-semibold">Can refund</th>
            <th scope="col" className="hidden py-2 pr-3 text-right font-semibold sm:table-cell">Worth inc VAT</th>
            <th scope="col" className="py-2 text-right font-semibold">Refund qty</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {lines.map((l) => (
            <tr key={l.lineNumber}>
              <td className="py-2 pr-3">
                <ProductCell name={l.name} sku={l.sku} src={l.imageUrl} />
              </td>
              <td className="hidden py-2 pr-3 text-right tabular-nums sm:table-cell">{formatInteger(l.quantity)}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{formatInteger(l.refundableQuantity)}</td>
              <td className="hidden py-2 pr-3 text-right tabular-nums sm:table-cell">{formatMoney(l.refundableGross)}</td>
              <td className="py-2 text-right">
                <input
                  type="number"
                  min={0}
                  max={l.refundableQuantity}
                  inputMode="numeric"
                  disabled={l.refundableQuantity === 0}
                  aria-label={`Refund quantity of ${l.name}`}
                  value={quantities[l.lineNumber] ?? 0}
                  onChange={(e) => onChange(l.lineNumber, Math.min(l.refundableQuantity, Math.max(0, Math.floor(Number(e.target.value)) || 0)))}
                  className="h-11 w-20 rounded-md border border-border-strong bg-field px-2 text-right text-body tabular-nums outline-none focus:border-focus focus:ring-3 focus:ring-focus/25 disabled:opacity-55"
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
