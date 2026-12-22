'use client';

import { FileText, Mail, ShoppingCart } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { ActionDialog, useDialogs } from '@/components/screens/ActionDialog';
import { CUSTOMER_TYPE_LABELS } from '@/components/screens/cells';
import { RecordColumns, RecordHeader, RecordLoader } from '@/components/screens/RecordScreen';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { DataTable } from '@/components/ui/DataTable';
import { TextField } from '@/components/ui/Field';
import { DefinitionList, MetaLine, Panel, Timeline, TotalsList } from '@/components/ui/Panel';
import { formatDateTime, formatInteger, formatMoney } from '@/lib/format';
import { basketsService } from '@/lib/services/baskets';
import { ordersService } from '@/lib/services/orders';
import { quotationsService } from '@/lib/services/quotations';

/** Basket details and edit, design 107. */
export function BasketDetail() {
  return (
    <RecordLoader get={basketsService.get} backHref="/baskets" backLabel="Back to baskets" noun="Basket">
      {(basket, resource) => <BasketRecord basket={basket} onChange={resource.reload} />}
    </RecordLoader>
  );
}

function BasketRecord({ basket: b, onChange }) {
  const router = useRouter();
  const { toast } = useToast();
  const dialogs = useDialogs();
  const open = ['ACTIVE', 'ABANDONED'].includes(b.status);
  const [quantities, setQuantities] = useState(() => Object.fromEntries(b.lines.map((l) => [l.productId, String(l.quantity)])));

  return (
    <>
      <RecordHeader
        backHref={b.customer.type === 'GUEST' ? '/guest-baskets' : '/baskets'}
        backLabel="Back to baskets"
        eyebrow={CUSTOMER_TYPE_LABELS[b.customer.type]}
        title={b.reference}
        badges={<StatusBadge status={b.status} />}
        meta={<MetaLine items={[`Created ${formatDateTime(b.createdAt)}`, `Last customer activity ${formatDateTime(b.lastActivityAt)}`, b.device]} />}
        actions={
          open && (
            <>
              {b.status === 'ABANDONED' && b.customer.email && (
                <Button
                  variant="secondary"
                  icon={Mail}
                  onClick={async () => {
                    await basketsService.sendRecovery(b.id);
                    toast({ title: 'Recovery reminder sent', description: b.customer.email, tone: 'success' });
                    onChange();
                  }}
                >
                  {b.recoveryEmailSentAt ? 'Send follow-up' : 'Send reminder'}
                </Button>
              )}
              {b.customer.type === 'TRADE' && (
                <Button variant="secondary" icon={FileText} onClick={() => dialogs.open('quote')}>
                  Create quotation
                </Button>
              )}
              <Button icon={ShoppingCart} onClick={() => dialogs.open('convert')}>
                Convert into order
              </Button>
            </>
          )
        }
      />
      <RecordColumns
        main={
          <>
            <Panel title="Basket products and pricing" description="Edits apply to this basket only. They do not change catalogue prices or reserve stock." flush>
              <DataTable
                columns={[
                  { key: 'product', header: 'Product', primary: true, cell: (l) => l.name },
                  { key: 'sku', header: 'SKU', mobile: 'subtitle', cell: (l) => <span className="font-mono text-meta">{l.sku}</span> },
                  {
                    key: 'qty',
                    header: 'Quantity',
                    cell: (l) =>
                      open ? (
                        <input
                          type="number"
                          min={0}
                          inputMode="numeric"
                          aria-label={`Quantity of ${l.name}`}
                          value={quantities[l.productId]}
                          onChange={(e) => setQuantities((q) => ({ ...q, [l.productId]: e.target.value }))}
                          className="h-11 w-20 rounded-md border border-border-strong bg-surface px-2 text-center text-body tabular-nums outline-none focus:border-focus focus:ring-3 focus:ring-focus/25"
                        />
                      ) : (
                        formatInteger(l.quantity)
                      ),
                  },
                  { key: 'unit', header: 'Unit ex VAT', align: 'right', cell: (l) => formatMoney(l.unitPriceExVat) },
                  { key: 'total', header: 'Line ex VAT', align: 'right', mobile: 'end', cell: (l) => formatMoney(l.lineTotalExVat) },
                ]}
                rows={b.lines}
                rowKey={(l) => l.productId}
                caption="Basket lines"
                minWidth="40rem"
              />
              {open && (
                <div className="flex justify-end border-t border-border p-4">
                  <Button variant="secondary" onClick={() => dialogs.open('edit')}>
                    Save quantities
                  </Button>
                </div>
              )}
            </Panel>
            <Panel title="Basket activity">
              <Timeline
                label="Basket activity"
                items={[
                  { label: 'Basket created', meta: formatDateTime(b.createdAt) },
                  { label: 'Last customer activity', meta: `${formatDateTime(b.lastActivityAt)} · ${b.device}` },
                  ...(b.recoveryEmailSentAt ? [{ label: 'Recovery reminder sent', meta: formatDateTime(b.recoveryEmailSentAt) }] : []),
                  ...(b.convertedOrderNumber ? [{ label: `Converted to order #${b.convertedOrderNumber}` }] : []),
                  ...(b.editReason ? [{ label: 'Quantities changed by staff', detail: b.editReason }] : []),
                ]}
              />
            </Panel>
          </>
        }
        side={
          <>
            <Panel title="Basket total" description="Indicative; not revenue">
              <TotalsList
                rows={[
                  { label: 'Subtotal ex VAT', value: formatMoney(b.subtotalExVat) },
                  { label: 'VAT (20%)', value: formatMoney(b.vatAmount) },
                  { label: 'Total inc VAT', value: formatMoney(b.totalIncVat), emphasis: true },
                ]}
              />
              {b.couponCode && <p className="mt-3 text-caption text-muted">Coupon {b.couponCode} applied</p>}
            </Panel>
            <Panel title="Customer">
              <DefinitionList
                columns={1}
                items={[
                  { label: 'Name', value: b.customer.company ? `${b.customer.company} · ${b.customer.name}` : b.customer.name },
                  { label: 'Reference', value: b.customer.code },
                  { label: 'Email', value: b.customer.email ?? 'Anonymous session' },
                  { label: 'Phone', value: b.customer.phone ?? '—' },
                ]}
              />
            </Panel>
          </>
        }
      />

      <ActionDialog
        open={dialogs.is('edit')}
        onClose={dialogs.close}
        title="Save basket quantities"
        description="The customer sees the new quantities next time they open their basket. A quantity of 0 removes the line."
        confirmLabel="Save quantities"
        noteLabel="Reason"
        noteRequired
        onConfirm={async ({ note }) => {
          await basketsService.updateLines(b.id, Object.entries(quantities).map(([productId, q]) => ({ productId, quantity: Math.max(0, Number(q) || 0) })), note);
          onChange();
        }}
        successMessage="Basket updated"
      />
      <ActionDialog
        open={dialogs.is('quote')}
        onClose={dialogs.close}
        title="Start a quote from this basket"
        description="A quote request is started for the Trade account with these lines. You set the quoted prices before anything is sent."
        confirmLabel="Start quote"
        onConfirm={async () => {
          const q = await quotationsService.start({ accountId: b.customer.id, lines: b.lines.map((l) => ({ productId: l.productId, quantity: l.quantity })) });
          router.push(`/quotations/edit?id=${q.id}`);
        }}
        successMessage="Quote started"
      />
      <ConvertDialog open={dialogs.is('convert')} onClose={dialogs.close} basket={b} />
    </>
  );
}

function ConvertDialog({ open, onClose, basket: b }) {
  const router = useRouter();
  const [po, setPo] = useState('');
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title={`Convert ${b.reference} into an order`}
      description={`Creates a pending manual order for ${b.customer.company ?? b.customer.name}. ${b.customer.type === 'TRADE' ? 'It is invoiced to the Trade account.' : 'A Stripe payment link is prepared for the customer.'}`}
      confirmLabel="Create order"
      onConfirm={async () => {
        const order = await ordersService.create({
          customerId: b.customer.id,
          lines: b.lines.map((l) => ({ productId: l.productId, quantity: l.quantity })),
          deliveryMethod: 'DELIVERY',
          carrier: 'DPD UK',
          deliveryExVat: '10.00',
          paymentMethod: b.customer.type === 'TRADE' ? 'TRADE_INVOICE' : 'STRIPE_CARD',
          discountPercent: 0,
          poReference: po,
          note: `Converted from basket ${b.reference}`,
        });
        router.push(`/orders/view?id=${order.id}`);
      }}
      successMessage="Order created"
    >
      <TextField label="Purchase order reference (optional)" value={po} onChange={(e) => setPo(e.target.value)} />
    </ActionDialog>
  );
}
