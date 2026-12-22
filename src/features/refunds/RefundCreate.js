'use client';

import { ShieldCheck } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { SelectField, TextArea, TextField } from '@/components/ui/Field';
import { DefinitionList, Panel, TotalsList } from '@/components/ui/Panel';
import { Skeleton } from '@/components/ui/States';
import { Tabs } from '@/components/ui/Tabs';
import { errorMessage } from '@/lib/api/errors';
import { formatMoney } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { ordersService } from '@/lib/services/orders';
import { REFUND_METHODS, refundsService } from '@/lib/services/refunds';

const REASONS = ['Goods returned', 'Damaged in transit', 'Price adjustment', 'Late delivery goodwill', 'Duplicate charge', 'Order cancelled'];

/** Create refund with the partial VAT calculator (design 165). `?order=` and `?return=` pre-fill it. */
export function RefundCreate() {
  const params = useSearchParams();
  const router = useRouter();
  const { toast } = useToast();
  const orders = useResource(() => ordersService.list({ filters: { paymentStatus: 'PAID' } }), []);
  const [orderId, setOrderId] = useState(params.get('order') ?? '');
  const returnNumber = params.get('return');
  const [type, setType] = useState('PARTIAL');
  const [net, setNet] = useState('');
  const [deduction, setDeduction] = useState('0.00');
  const [reason, setReason] = useState(returnNumber ? 'Goods returned' : REASONS[2]);
  const [method, setMethod] = useState('ORIGINAL_PAYMENT');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const order = orders.data?.find((o) => o.id === orderId) ?? null;
  const calc = useResource(
    () => (order && type === 'PARTIAL' && net ? refundsService.calculate({ netExVat: net, deductionExVat: deduction, orderTotal: order.totalIncVat }) : Promise.resolve(null)),
    [order?.id, type, net, deduction],
  );
  const amount = type === 'FULL' ? order?.totalIncVat : calc.data?.grossIncVat;

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      if (!amount || amount === '0.00') throw new Error('Enter the amount to refund.');
      if (calc.data?.exceedsOrder) throw new Error('The refund is more than the order total.');
      const refund = await refundsService.create({ orderId, returnNumber, amount, type, reason, method, note });
      toast({ title: `Refund ${refund.number} created`, description: 'It needs finance approval before payout.', tone: 'success' });
      router.push(`/refunds/view?id=${refund.id}`);
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow={`Refund management${returnNumber ? ` · ${returnNumber}` : ''}`}
        title="Create refund"
        description="Creating a refund does not restock inventory. A finance approver signs it off before any money moves."
        actions={
          <>
            <Button variant="ghost" href="/refunds">
              Cancel
            </Button>
            <Button icon={ShieldCheck} loading={busy} disabled={!order} onClick={submit}>
              Submit for approval
            </Button>
          </>
        }
      />
      <div className="grid items-start gap-4 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:col-span-2">
          <Panel title="Order">
            {orders.data ? (
              <SelectField
                label="Paid order"
                value={orderId}
                onChange={(e) => setOrderId(e.target.value)}
                options={[{ value: '', label: 'Choose a paid order…', disabled: true }, ...orders.data.map((o) => ({ value: o.id, label: `#${o.orderNumber} · ${o.customer.company ?? o.customer.name} · ${formatMoney(o.totalIncVat)}` }))]}
              />
            ) : (
              <Skeleton className="h-11" />
            )}
            {order && (
              <DefinitionList
                className="mt-4"
                items={[
                  { label: 'Order total', value: formatMoney(order.totalIncVat) },
                  { label: 'Paid by', value: order.paymentMethod.replace(/_/g, ' ').toLowerCase() },
                  { label: 'Invoice', value: order.invoiceNumber ?? '—' },
                  { label: 'Customer', value: order.customer.company ?? order.customer.name },
                ]}
              />
            )}
          </Panel>
          <Panel title="Refund amount (GBP)">
            <Tabs
              tabs={[
                { value: 'PARTIAL', label: 'Partial refund' },
                { value: 'FULL', label: 'Full refund' },
              ]}
              value={type}
              onChange={setType}
              ariaLabel="Refund type"
              idBase="refund-type"
              className="mb-4"
            />
            {type === 'PARTIAL' ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField label="Refund net amount ex VAT (£)" inputMode="decimal" value={net} onChange={(e) => setNet(e.target.value.replace(/[^\d.]/g, ''))} placeholder="120.00" />
                <TextField label="Restocking or deduction ex VAT (£)" inputMode="decimal" value={deduction} onChange={(e) => setDeduction(e.target.value.replace(/[^\d.]/g, ''))} />
              </div>
            ) : (
              <p className="text-caption text-muted">The whole order total {order ? `(${formatMoney(order.totalIncVat)})` : ''} is refunded.</p>
            )}
          </Panel>
          <Panel title="Reason and payout">
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} options={REASONS.map((r) => ({ value: r, label: r }))} />
              <SelectField label="Refund to" value={method} onChange={(e) => setMethod(e.target.value)} options={Object.entries(REFUND_METHODS).map(([value, label]) => ({ value, label }))} />
            </div>
            <TextArea label="Note for the approver" className="mt-4" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </Panel>
          {error && (
            <p role="alert" className="text-body text-danger">
              {error}
            </p>
          )}
        </div>
        <Panel title="Refund calculation" description="Duplicate refund guard active" className="lg:sticky lg:top-20">
          {type === 'FULL' && order ? (
            <TotalsList rows={[{ label: 'Full refund inc VAT', value: formatMoney(order.totalIncVat), emphasis: true }]} />
          ) : calc.data ? (
            <TotalsList
              rows={[
                { label: 'Net ex VAT (after deduction)', value: formatMoney(calc.data.netExVat) },
                { label: 'UK VAT (20%)', value: formatMoney(calc.data.vatAmount) },
                { label: 'Gross refund', value: formatMoney(calc.data.grossIncVat), emphasis: true, tone: calc.data.exceedsOrder ? 'danger' : undefined },
              ]}
            />
          ) : (
            <p className="text-caption text-muted">Choose the order and enter an amount.</p>
          )}
        </Panel>
      </div>
    </>
  );
}
