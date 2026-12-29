'use client';

import { Send } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import { ProductCell } from '@/components/screens/ProductCell';
import { Button } from '@/components/ui/Button';
import { SelectField, TextArea } from '@/components/ui/Field';
import { Panel } from '@/components/ui/Panel';
import { Skeleton } from '@/components/ui/States';
import { errorMessage } from '@/lib/api/errors';
import { formatInteger, formatMoney } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { RETURN_METHODS, RETURN_REASONS, returnsService } from '@/lib/services/returns';

/** Create return request (design 162). `?order=` pre-selects the order. */
export function ReturnCreate() {
  const params = useSearchParams();
  const router = useRouter();
  const { toast } = useToast();
  const orders = useResource(() => returnsService.eligibleOrders(), []);
  const [orderId, setOrderId] = useState(params.get('order') ?? '');
  const [reason, setReason] = useState(RETURN_REASONS[0]);
  const [method, setMethod] = useState('COURIER_COLLECTION');
  const [comment, setComment] = useState('');
  const [quantities, setQuantities] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const order = orders.data?.find((o) => o.id === orderId);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const rma = await returnsService.create({ orderId, reason, method, comment, lines: Object.entries(quantities).map(([productId, quantity]) => ({ productId, quantity: Number(quantity) || 0 })) });
      toast({ title: `Return ${rma.number} created`, description: 'Stock is not restocked until the items are inspected.', tone: 'success' });
      router.push(`/returns/view?id=${rma.id}`);
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Returns · new RMA"
        title="Create return request"
        actions={
          <>
            <Button variant="ghost" href="/returns">
              Cancel
            </Button>
            <Button icon={Send} loading={busy} disabled={!order} onClick={submit}>
              Submit return request
            </Button>
          </>
        }
      />
      <div className="flex flex-col gap-4">
        <Panel title="1. Order and return reason">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {orders.data ? (
              <SelectField
                label="Source order"
                value={orderId}
                onChange={(e) => {
                  setOrderId(e.target.value);
                  setQuantities({});
                }}
                options={[{ value: '', label: 'Choose a delivered order…', disabled: true }, ...orders.data.map((o) => ({ value: o.id, label: `#${o.orderNumber} · ${o.customer.company ?? o.customer.name}` }))]}
              />
            ) : (
              <Skeleton className="h-11" />
            )}
            <SelectField label="Return reason" value={reason} onChange={(e) => setReason(e.target.value)} options={RETURN_REASONS.map((r) => ({ value: r, label: r }))} />
            <SelectField label="Collection method (UK)" value={method} onChange={(e) => setMethod(e.target.value)} options={Object.entries(RETURN_METHODS).map(([value, label]) => ({ value, label }))} />
          </div>
          <TextArea label="Customer comment" className="mt-4" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} />
        </Panel>
        <Panel title="2. Items and quantities to return" description="Stock is never restocked when a return is created.">
          {!order ? (
            <p className="text-caption text-muted">Choose the order first.</p>
          ) : (
            <div className="relative overflow-x-auto">
              <table className="w-full min-w-[36rem] text-body">
                <caption className="sr-only">Order lines</caption>
                <thead className="text-left text-meta text-muted">
                  <tr className="border-b border-border">
                    <th scope="col" className="py-2 pr-3 font-semibold">Product</th>
                    <th scope="col" className="py-2 pr-3 text-right font-semibold">Delivered</th>
                    <th scope="col" className="py-2 pr-3 text-right font-semibold">Return qty</th>
                    <th scope="col" className="py-2 text-right font-semibold">Unit ex VAT</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {order.lines.map((l) => (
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
                          aria-label={`Return quantity of ${l.name}`}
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
          )}
        </Panel>
        {error && (
          <p role="alert" className="text-body text-danger">
            {error}
          </p>
        )}
      </div>
    </>
  );
}
