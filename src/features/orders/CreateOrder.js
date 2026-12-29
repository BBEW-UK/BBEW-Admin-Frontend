'use client';

import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useLayoutEffect, useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import { CUSTOMER_TYPE_LABELS } from '@/components/screens/cells';
import { ProductLinesEditor } from '@/components/screens/ProductLinesEditor';
import { Button } from '@/components/ui/Button';
import { SelectField, TextArea, TextField } from '@/components/ui/Field';
import { DefinitionList, Panel, Stepper, TotalsList } from '@/components/ui/Panel';
import { ErrorState, Skeleton } from '@/components/ui/States';
import { Tabs } from '@/components/ui/Tabs';
import { ApiNotAvailableError, errorMessage } from '@/lib/api/errors';
import { formatMoney } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { ordersService } from '@/lib/services/orders';

const STEPS = ['Select customer', 'Add products', 'Pricing and discounts', 'Delivery and payment', 'Review and create'];

export const DELIVERY_OPTIONS = [
  { value: 'DPD_NEXT_DAY', label: 'DPD Next Day UK (£10.00 ex VAT)', method: 'DELIVERY', carrier: 'DPD UK', deliveryExVat: '10.00' },
  { value: 'RM_TRACKED_24', label: 'Royal Mail Tracked 24 (£6.00 ex VAT)', method: 'DELIVERY', carrier: 'Royal Mail', deliveryExVat: '6.00' },
  { value: 'COLLECTION', label: 'Trade counter collection (free)', method: 'COLLECTION', carrier: null, deliveryExVat: '0.00' },
];

const PAYMENT_OPTIONS = {
  TRADE: [
    { value: 'TRADE_INVOICE', label: 'Trade account invoice (30 days)' },
    { value: 'STRIPE_CARD', label: 'Stripe secure payment link' },
    { value: 'BANK_TRANSFER', label: 'Bank transfer' },
  ],
  REGULAR: [{ value: 'STRIPE_CARD', label: 'Stripe secure payment link' }],
  GUEST: [{ value: 'STRIPE_CARD', label: 'Stripe secure payment link' }],
};

const EMPTY = { type: 'TRADE', customerId: '', lines: [], manualDiscount: '0', discountReason: '', delivery: 'DPD_NEXT_DAY', paymentMethod: 'TRADE_INVOICE', poReference: '', note: '' };

/** Manual order workspace, design 47: five steps for a Regular customer, Trade account or Guest. */
export function CreateOrder() {
  const router = useRouter();
  const { toast } = useToast();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  useLayoutEffect(() => () => setError(null), []);

  const parties = useResource(() => ordersService.parties(form.type), [form.type]);
  const party = parties.data?.find((p) => p.id === form.customerId) ?? null;
  const delivery = DELIVERY_OPTIONS.find((d) => d.value === form.delivery);
  const accountDiscount = party?.accountDiscountPercent ?? 0;
  const manualDiscount = Math.min(Math.max(Number(form.manualDiscount) || 0, 0), 20);
  const discountPercent = accountDiscount + manualDiscount;
  const linesKey = JSON.stringify(form.lines);
  const quote = useResource(
    () => (form.lines.length ? ordersService.quote({ customerType: form.type, lines: JSON.parse(linesKey), deliveryExVat: delivery.deliveryExVat, discountPercent }) : Promise.resolve(null)),
    [form.type, linesKey, delivery.deliveryExVat, discountPercent],
  );
  const lineTotals = Object.fromEntries((quote.data?.lines ?? []).map((l) => [l.productId, l.lineTotalExVat]));

  const blocker = [
    !party && 'Choose a customer to continue.',
    form.lines.length === 0 && 'Add at least one product.',
    manualDiscount > 0 && !form.discountReason.trim() && 'Give a reason for the manual discount.',
    null,
    null,
  ][step];

  const create = async () => {
    setSaving(true);
    setError(null);
    try {
      const order = await ordersService.create({
        customerId: party.id,
        lines: form.lines,
        deliveryMethod: delivery.method,
        carrier: delivery.carrier,
        deliveryExVat: delivery.deliveryExVat,
        paymentMethod: form.paymentMethod,
        discountPercent,
        poReference: form.poReference,
        note: [form.note, manualDiscount ? `Manual discount ${manualDiscount}%: ${form.discountReason}` : ''].filter(Boolean).join('\n'),
      });
      toast({ title: `Order #${order.orderNumber} created`, description: form.paymentMethod === 'STRIPE_CARD' ? 'A Stripe payment link is ready to send.' : undefined, tone: 'success' });
      router.push(`/orders/view?id=${order.id}`);
    } catch (e) {
      setError(errorMessage(e));
      setSaving(false);
    }
  };

  const totals = quote.data && (
    <TotalsList
      rows={[
        { label: 'Subtotal ex VAT', value: formatMoney(quote.data.subtotalExVat) },
        { label: `Discount (${discountPercent}%)`, value: `−${formatMoney(quote.data.discountExVat)}`, tone: Number(quote.data.discountExVat) ? 'success' : undefined },
        { label: 'Delivery ex VAT', value: formatMoney(quote.data.deliveryExVat) },
        { label: 'VAT (20%)', value: formatMoney(quote.data.vatAmount) },
        { label: 'Total inc VAT', value: formatMoney(quote.data.totalIncVat), emphasis: true },
      ]}
    />
  );

  // Live mode: staff order creation has no API yet, so the page says so instead of a blank form.
  if (parties.error instanceof ApiNotAvailableError) {
    return (
      <>
        <PageHeader back={{ href: '/orders', label: 'Back to orders' }} eyebrow="Manual order creation" title="Create new order" />
        <ErrorState error={parties.error} />
      </>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="Manual order creation"
        title="Create new order"
        description="Create an order for a Regular customer, Trade account or Guest."
        actions={
          <Button variant="ghost" href="/orders">
            Cancel
          </Button>
        }
      />
      <Stepper steps={STEPS} current={step} label="Create order steps" onStep={(i) => i < step && setStep(i)} className="mb-5" />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:col-span-2">
          {step === 0 && (
            <Panel title="Step 1 · Select customer">
              <Tabs
                tabs={['REGULAR', 'TRADE', 'GUEST'].map((t) => ({ value: t, label: CUSTOMER_TYPE_LABELS[t] }))}
                value={form.type}
                onChange={(type) => set({ type, customerId: '', lines: [], paymentMethod: PAYMENT_OPTIONS[type][0].value })}
                ariaLabel="Customer type"
                idBase="create-order-type"
                className="mb-4"
              />
              {parties.data ? (
                <SelectField
                  label={`Search ${CUSTOMER_TYPE_LABELS[form.type].toLowerCase()}`}
                  value={form.customerId}
                  onChange={(e) => set({ customerId: e.target.value })}
                  options={[{ value: '', label: 'Choose…', disabled: true }, ...parties.data.map((p) => ({ value: p.id, label: `${p.company ?? p.name} (${p.code})` }))]}
                />
              ) : (
                <Skeleton className="h-11" />
              )}
              {party && (
                <div className="mt-4 rounded-md border border-border bg-surface-2 p-4">
                  <p className="text-body font-semibold text-fg">{party.company ?? party.name}</p>
                  {party.type === 'TRADE' && <p className="text-meta text-primary-ink">Custom trade pricing active</p>}
                  <p className="mt-1 text-caption text-muted">
                    {[party.name, accountDiscount ? `${accountDiscount}% account discount` : null, `${party.address.town} ${party.address.postcode}`].filter(Boolean).join(' · ')}
                  </p>
                </div>
              )}
            </Panel>
          )}

          {step === 1 && (
            <Panel title="Step 2 · Add products" description={form.type === 'TRADE' ? 'Trade unit prices shown.' : 'List prices shown.'}>
              <ProductLinesEditor
                value={form.lines}
                onChange={(lines) => set({ lines })}
                searchProducts={ordersService.products}
                priceKey={form.type === 'TRADE' ? 'tradePriceExVat' : 'priceExVat'}
                lineTotals={lineTotals}
              />
            </Panel>
          )}

          {step === 2 && (
            <Panel title="Step 3 · Pricing and discounts">
              <p className="mb-4 text-caption text-muted">
                {form.type === 'TRADE' ? `Standard trade price${accountDiscount ? ` + ${accountDiscount}% account discount` : ''} applied automatically.` : 'List prices apply. Regular customers and guests have no account discount.'}
              </p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <TextField label="Manual order discount (%)" type="number" min={0} max={20} inputMode="decimal" value={form.manualDiscount} onChange={(e) => set({ manualDiscount: e.target.value })} hint="Up to 20%; needs a reason." />
                <TextField label="Discount reason" value={form.discountReason} onChange={(e) => set({ discountReason: e.target.value })} placeholder="Manual order-level discount reason (if authorised)…" />
              </div>
            </Panel>
          )}

          {step === 3 && (
            <Panel title="Step 4 · Delivery and payment">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <SelectField label="Delivery" value={form.delivery} onChange={(e) => set({ delivery: e.target.value })} options={DELIVERY_OPTIONS} />
                <SelectField label="Payment" value={form.paymentMethod} onChange={(e) => set({ paymentMethod: e.target.value })} options={PAYMENT_OPTIONS[form.type]} />
                <TextField label="Purchase order reference" value={form.poReference} onChange={(e) => set({ poReference: e.target.value })} placeholder="Optional" />
              </div>
              <TextArea label="Internal note" className="mt-4" rows={3} value={form.note} onChange={(e) => set({ note: e.target.value })} placeholder="Visible to staff only" />
            </Panel>
          )}

          {step === 4 && party && (
            <Panel title="Step 5 · Review and create">
              <DefinitionList
                items={[
                  { label: 'Customer', value: `${party.company ?? party.name} (${party.code})` },
                  { label: 'Customer type', value: CUSTOMER_TYPE_LABELS[party.type] },
                  { label: 'Products', value: `${form.lines.length} lines` },
                  { label: 'Delivery', value: delivery.label },
                  { label: 'Payment', value: PAYMENT_OPTIONS[form.type].find((p) => p.value === form.paymentMethod)?.label },
                  { label: 'PO reference', value: form.poReference || '—' },
                  { label: 'Delivery address', value: [party.address.line1, party.address.town, party.address.postcode].filter(Boolean).join(', '), wide: true },
                ]}
              />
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
                <Button icon={ArrowRight} disabled={Boolean(blocker)} onClick={() => setStep((s) => s + 1)}>
                  Continue
                </Button>
              ) : (
                <Button icon={Check} loading={saving} onClick={create}>
                  Create order
                </Button>
              )}
            </div>
          </div>
        </div>

        <Panel title="Order summary" className="h-fit lg:sticky lg:top-20">
          {party ? <p className="mb-3 text-caption text-fg">{party.company ?? party.name}</p> : <p className="mb-3 text-caption text-muted">No customer chosen yet.</p>}
          {form.lines.length === 0 ? <p className="text-caption text-muted">No products yet.</p> : (totals ?? <Skeleton className="h-36" />)}
        </Panel>
      </div>
    </>
  );
}
