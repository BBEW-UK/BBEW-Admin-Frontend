'use client';

import { CheckCircle2, ClipboardCheck, Copy, FileMinus, FileText, House, PackageOpen, Pencil, Printer, Receipt, RotateCcw, Send, ShoppingCart, Store, Truck, User, XCircle } from 'lucide-react';
import { useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { ActionDialog, useDialogs } from '@/components/screens/ActionDialog';
import { CustomerTypeBadge } from '@/components/screens/cells';
import { ProductCell } from '@/components/screens/ProductCell';
import { RecordColumns, RecordHeader, RecordLoader } from '@/components/screens/RecordScreen';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { SelectField, TextArea, TextField } from '@/components/ui/Field';
import { KpiCard } from '@/components/ui/KpiCards';
import { DefinitionList, MetaLine, Panel, Timeline, TotalsList } from '@/components/ui/Panel';
import { ProgressSteps } from '@/components/ui/ProgressSteps';
import { errorMessage } from '@/lib/api/errors';
import { useAuth } from '@/lib/auth/AuthProvider';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { formatDateTime, formatInteger, formatMoney, formatMoneyShort, humanize } from '@/lib/format';
import { CANCEL_REASONS, canEditLines, CARRIERS, orderActions, isAdminOrder, ordersService } from '@/lib/services/orders';

/** Delivery note number from the order reference: O-000042 → DN-000042, BBEW-10482 → DN-10482. */
export const deliveryNoteNumber = (order) => `DN-${order.orderNumber.replace(/^[A-Z]+-/, '')}`;

/**
 * The order's path for the progress bar: placed → confirmed → processing → dispatched or
 * ready → delivered or collected. A cancelled order shows the stages it reached, then where
 * it stopped.
 */
function progressOf(order) {
  const collection = order.deliveryMethod === 'COLLECTION';
  const f = order.fulfilmentStatus;
  const delayed = f === 'DELAYED';
  const latest = (match) => [...order.timeline].reverse().find((t) => t.label.startsWith(match));
  const steps = [
    { label: 'Placed', icon: ShoppingCart, match: 'Order placed', now: order.paymentStatus === 'AWAITING_PAYMENT' ? 'Waiting for payment' : 'Waiting for confirmation' },
    { label: 'Confirmed', icon: ClipboardCheck, match: 'Order confirmed', now: 'Ready to pick' },
    { label: delayed ? 'Delayed' : 'Processing', icon: PackageOpen, match: delayed ? 'Fulfilment: delayed' : 'Fulfilment: processing', now: delayed ? (latest('Fulfilment: delayed')?.note ?? 'Held up in the warehouse') : 'Picking and packing' },
    collection
      ? { label: 'Ready for collection', icon: Store, match: 'Fulfilment: ready for collection', now: 'Waiting for the customer' }
      : { label: 'Dispatched', icon: Truck, match: 'Fulfilment: dispatched', now: 'On its way' },
    { label: collection ? 'Collected' : 'Delivered', icon: House, match: collection ? 'Fulfilment: collected' : 'Fulfilment: delivered' },
  ];

  if (order.status === 'CANCELLED') {
    const cancelled = [...order.timeline].reverse().find((t) => /cancelled/i.test(t.label));
    const reached = steps.filter((step, i) => i === 0 || latest(step.match));
    return [
      ...reached.map(({ label, icon, match }) => ({ label, icon, state: 'done', meta: formatDateTime(latest(match)?.at ?? order.placedAt) })),
      { label: 'Cancelled', icon: XCircle, state: 'stopped', detail: order.cancelReason ?? undefined, meta: cancelled ? formatDateTime(cancelled.at) : undefined },
    ];
  }

  const reached =
    order.status === 'PLACED' ? 0
      : ['DELIVERED', 'COLLECTED'].includes(f) ? 4
        : ['DISPATCHED', 'READY_FOR_COLLECTION'].includes(f) ? 3
          : ['PROCESSING', 'DELAYED'].includes(f) ? 2
            : 1;
  return steps.map(({ label, icon, match, now }, i) => {
    const state = i < reached || (i === reached && i === 4) ? 'done' : i === reached ? 'current' : 'upcoming';
    const at = latest(match)?.at ?? (i === 0 ? order.placedAt : null);
    return { label, icon, state, detail: state === 'current' ? now : undefined, meta: state === 'upcoming' ? 'Waiting' : at ? formatDateTime(at) : state === 'done' ? 'Done' : undefined };
  });
}

/** "Stage 3 of 5", "Complete" or "Cancelled", beside the progress title. */
function StageBadge({ steps }) {
  if (steps.some((s) => s.state === 'stopped')) return <Badge tone="danger">Cancelled</Badge>;
  const current = steps.findIndex((s) => s.state === 'current');
  return current === -1 ? <Badge tone="success">Complete</Badge> : <Badge tone="info">{`Stage ${current + 1} of ${steps.length}`}</Badge>;
}

export function OrderDetail() {
  return (
    <RecordLoader get={ordersService.get} backHref="/orders" backLabel="Back to orders" noun="Order">
      {(order, resource) => <OrderRecord order={order} onChange={resource.setData} />}
    </RecordLoader>
  );
}

function OrderRecord({ order, onChange }) {
  const dialogs = useDialogs();
  const { toast } = useToast();
  const { can } = useAuth();
  const { documents } = order;
  const refunded = order.refundStatus && order.refundStatus !== 'NONE';
  const lineCount = order.lines.reduce((n, l) => n + l.quantity, 0);
  const actions = orderActions(order);
  const editable = canEditLines(order);
  const update = (promise) => promise.then((next) => onChange(next));
  const progress = progressOf(order);
  const address = order.delivery.address;
  const paid = order.amountPaid !== null && order.amountPaid !== undefined;

  return (
    <>
      <RecordHeader
        backHref="/orders"
        backLabel="Back to orders"
        eyebrow={order.channel === 'QUOTATION' ? `From quote ${order.quotationNumber}` : order.channel === 'MANUAL' ? 'Manual order' : 'Website order'}
        title={`Order ${order.orderNumber}`}
        badges={
          <>
            {isAdminOrder(order) && <Badge tone="info">Created by admin</Badge>}
            <StatusBadge status={order.status} />
            <StatusBadge status={order.fulfilmentStatus} label={`Fulfilment: ${humanize(order.fulfilmentStatus)}`} />
            <StatusBadge status={order.paymentStatus} label={`Payment: ${humanize(order.paymentStatus)}`} />
            {refunded && <StatusBadge status={order.refundStatus} label={humanize(order.refundStatus)} />}
          </>
        }
        meta={
          <MetaLine
            items={[
              `Placed ${formatDateTime(order.placedAt)}`,
              <CustomerTypeBadge key="t" type={order.customer.type} />,
              order.deliveryMethod === 'COLLECTION' ? 'Collection' : 'Delivery',
              order.poReference && `PO ${order.poReference}`,
            ]}
          />
        }
        actions={
          // Phones: the buttons share the full width.
          <div className="flex w-full flex-wrap gap-2 *:flex-1 sm:w-auto sm:*:flex-none">
            {editable && (
              <Button variant="secondary" icon={Pencil} onClick={() => dialogs.open('edit')}>
                Edit order
              </Button>
            )}
            {actions.nextFulfilmentSteps.length > 0 && (
              <Button variant="secondary" onClick={() => dialogs.open('status')}>
                Update fulfilment
              </Button>
            )}
            {actions.nextFulfilmentSteps.includes('DISPATCHED') && (
              <Button icon={Truck} onClick={() => dialogs.open('dispatch')}>
                Dispatch
              </Button>
            )}
            {actions.canSetTracking && (
              <Button variant="secondary" icon={Truck} onClick={() => dialogs.open('tracking')}>
                {order.delivery.trackingNumber ? 'Edit tracking' : 'Add tracking'}
              </Button>
            )}
            {actions.canConfirm && (
              <Button icon={CheckCircle2} onClick={() => dialogs.open('confirm')}>
                Confirm order
              </Button>
            )}
          </div>
        }
      />

      {order.status === 'PLACED' && order.paymentStatus === 'AWAITING_PAYMENT' && (
        <p role="status" className="mb-5 rounded-md border border-warning/40 bg-warning-soft p-3 text-body text-fg">
          Waiting for payment. The order can be confirmed once it is paid{order.paymentDueAt ? `; unpaid, it is cancelled on ${formatDateTime(order.paymentDueAt)}` : ''}.
        </p>
      )}
      {order.status === 'CANCELLED' && order.paymentStatus === 'PAID' && order.refundStatus !== 'REFUNDED' && (
        <p role="status" className="mb-5 rounded-md border border-warning/40 bg-warning-soft p-3 text-body text-fg">
          This order was paid before it was cancelled. Refund it to give the money back.
        </p>
      )}

      <Panel title="Order progress" actions={<StageBadge steps={progress} />} className="mb-4 lg:mb-5" bodyClassName="px-0 pt-2 sm:px-2 sm:pt-3">
        <ProgressSteps label="Order progress" items={progress} />
      </Panel>

      <section aria-label="Order figures" className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:mb-6 xl:grid-cols-6">
        {[
          { id: 'total', label: 'Order total', value: () => order.totalIncVat, format: formatMoney },
          { id: 'skus', label: 'Products', value: () => `${order.lines.length} SKUs` },
          { id: 'qty', label: 'Total quantity', value: () => lineCount },
          { id: 'discount', label: 'Discount', value: () => `-${formatMoneyShort(order.discountExVat)}` },
          { id: 'vat', label: 'VAT', value: () => order.vatAmount, format: formatMoney },
          { id: 'paid', label: 'Amount paid', value: () => order.amountPaid, format: formatMoney },
        ].map((card) => (
          <KpiCard key={card.id} card={card} data={order} />
        ))}
      </section>

      <RecordColumns
        main={
          <>
            <Panel title="Ordered products" description="Prices as charged when the order was placed" flush>
              {/* Phones: one block per product, so nothing scrolls sideways. */}
              <ul aria-label="Ordered products" className="divide-y divide-border sm:hidden">
                {order.lines.map((l) => (
                  <li key={l.lineNumber ?? l.productId} className="px-4 py-3">
                    <ProductCell name={l.name} sku={l.sku} src={l.imageUrl} detail={[l.brand, l.promotionLabel].filter(Boolean).join(' · ')} className="text-body" />
                    <div className="mt-1.5 flex items-baseline justify-between gap-3 tabular-nums">
                      <p className="text-body text-muted">
                        {formatInteger(l.quantity)} × {formatMoney(l.unitPriceExVat)}
                      </p>
                      <p className="text-body font-semibold text-fg">{formatMoney(l.lineTotalExVat)}</p>
                    </div>
                    {Number(l.discountExVat) > 0 && (
                      <p className="text-meta text-muted tabular-nums">
                        List {formatMoney(l.regularUnitExVat)} · discount -{formatMoney(l.discountExVat)}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
              <div className="relative hidden overflow-x-auto sm:block">
                <table className="w-full min-w-[40rem] text-body">
                  <caption className="sr-only">Ordered products</caption>
                  <thead>
                    <tr className="border-b border-border text-left text-meta text-muted">
                      <th scope="col" className="px-4 py-2.5 font-semibold sm:px-5">Product</th>
                      <th scope="col" className="px-3 py-2.5 text-right font-semibold">Qty</th>
                      <th scope="col" className="px-3 py-2.5 text-right font-semibold">List</th>
                      <th scope="col" className="px-3 py-2.5 text-right font-semibold">Unit</th>
                      <th scope="col" className="px-3 py-2.5 text-right font-semibold">Discount</th>
                      <th scope="col" className="px-4 py-2.5 text-right font-semibold sm:px-5">Line ex. VAT</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {order.lines.map((l) => (
                      <tr key={l.lineNumber ?? l.productId}>
                        <td className="px-4 py-3 sm:px-5">
                          <ProductCell name={l.name} sku={l.sku} src={l.imageUrl} detail={[l.brand, l.promotionLabel].filter(Boolean).join(' · ')} />
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums">{formatInteger(l.quantity)}</td>
                        <td className="px-3 py-3 text-right tabular-nums text-muted">{formatMoney(l.regularUnitExVat)}</td>
                        <td className="px-3 py-3 text-right tabular-nums">{formatMoney(l.unitPriceExVat)}</td>
                        <td className="px-3 py-3 text-right tabular-nums">{Number(l.discountExVat) ? `-${formatMoney(l.discountExVat)}` : '—'}</td>
                        <td className="px-4 py-3 text-right tabular-nums sm:px-5">{formatMoney(l.lineTotalExVat)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>

            <Panel title="Financial breakdown">
              <TotalsList
                rows={[
                  { label: 'Product subtotal (ex. VAT)', value: formatMoney(order.subtotalExVat) },
                  { label: 'Discounts', value: `-${formatMoney(order.discountExVat)}` },
                  { label: `Delivery (${order.delivery.carrier ?? (order.deliveryMethod === 'COLLECTION' ? 'collection' : 'delivery')}, ex. VAT)`, value: formatMoney(order.deliveryExVat) },
                  { label: 'UK VAT', value: formatMoney(order.vatAmount) },
                  { label: 'Total inc. VAT', value: formatMoney(order.totalIncVat), emphasis: true },
                  ...(paid
                    ? [
                        { label: order.paymentMethod ? `Paid (${humanize(order.paymentMethod)})` : 'Paid', value: formatMoney(order.amountPaid), tone: 'success' },
                        { label: 'Outstanding balance', value: formatMoney(order.outstanding), tone: Number(order.outstanding) > 0 ? 'danger' : undefined },
                      ]
                    : []),
                ]}
              />
            </Panel>

            <Panel title="Activity history">
              <Timeline label="Order activity" items={[...order.timeline].reverse().map((t) => ({ label: t.label, detail: t.note, meta: `${formatDateTime(t.at)} · ${t.by}` }))} />
            </Panel>
          </>
        }
        side={
          <>
            <Panel title="Documents">
              <ul className="flex flex-col gap-2">
                <DocumentRow icon={FileText} title={documents.invoice ? `VAT invoice · ${documents.invoice.number}` : 'VAT invoice'} detail={documents.invoice ? `${humanize(order.paymentStatus)} · ${formatMoney(order.totalIncVat)}` : documents.unavailable ? 'Not available to your role' : 'Issued when the order is paid'} href={documents.invoice ? `/invoices/view?id=${documents.invoice.id}` : undefined} />
                <DocumentRow icon={Receipt} title="Payment receipt" detail={documents.unavailable ? 'Not available to your role' : paid && order.amountPaid !== '0.00' ? `${humanize(order.paymentMethod)} · ${formatMoney(order.amountPaid)}` : 'No payment yet'} href={documents.paymentId ? `/payments/receipt?id=${documents.paymentId}` : undefined} />
                {documents.creditNotes.map((c) => (
                  <DocumentRow key={c.id} icon={FileMinus} title={`Credit note · ${c.number}`} detail={`−${formatMoney(c.totalIncVat)}`} href={`/credit-notes/view?id=${c.id}`} />
                ))}
                <DocumentRow
                  icon={PackageOpen}
                  title={`Delivery note · ${deliveryNoteNumber(order)}`}
                  detail={[order.delivery.parcels && `${order.delivery.parcels} parcel(s)`, order.delivery.carrier ?? (order.deliveryMethod === 'COLLECTION' ? 'Collection' : 'Delivery')].filter(Boolean).join(' · ')}
                  onClick={() => dialogs.open('slip')}
                  actionIcon={Printer}
                  actionLabel="Print"
                />
              </ul>
              <div className="mt-3 flex flex-wrap gap-2">
                {order.status === 'COMPLETED' && (
                  <Button variant="secondary" size="sm" icon={RotateCcw} href={`/returns/new?order=${order.orderNumber}`}>
                    Raise return
                  </Button>
                )}
                {documents.canRefund && can(PERMISSIONS.REFUNDS_CREATE) && (
                  <Button variant="secondary" size="sm" href={`/refunds/new?order=${order.id}`}>
                    Refund
                  </Button>
                )}
                {actions.canCancel && (
                  <Button variant="ghost" size="sm" icon={XCircle} onClick={() => dialogs.open('cancel')} className="text-danger">
                    Cancel order
                  </Button>
                )}
              </div>
            </Panel>

            <Panel title={order.customer.type === 'TRADE' ? 'Trade account' : order.customer.type === 'GUEST' ? 'Guest customer' : 'Customer'}>
              <DefinitionList
                columns={1}
                items={[
                  { label: 'Name', value: order.customer.name },
                  order.customer.company && order.customer.company !== order.customer.name && { label: 'Company', value: order.customer.company },
                  order.customer.code && { label: 'Reference', value: <span className="font-mono text-meta">{order.customer.code}</span> },
                  order.customer.email && { label: 'Email', value: order.customer.email },
                  order.customer.phone && { label: 'Phone', value: order.customer.phone },
                ].filter(Boolean)}
              />
              {order.customer.type === 'GUEST' ? (
                <Button variant="secondary" size="sm" className="mt-3" href={`/guests/view?id=${order.customer.id}`}>
                  Guest profile
                </Button>
              ) : (
                <Button variant="secondary" size="sm" icon={User} className="mt-3" href={`/customers?open=${order.customer.id}`}>
                  Open customer
                </Button>
              )}
            </Panel>

            {(order.customerNote || order.couponCode || order.cancelReason) && (
              <Panel title="From the customer">
                <DefinitionList
                  columns={1}
                  items={[
                    order.customerNote && { label: 'Order note', value: order.customerNote },
                    order.couponCode && { label: 'Coupon', value: <span className="font-mono text-meta">{order.couponCode}</span> },
                    order.cancelReason && { label: 'Cancellation reason', value: order.cancelReason },
                  ].filter(Boolean)}
                />
              </Panel>
            )}

            <Panel
              title={order.deliveryMethod === 'COLLECTION' ? 'Collection' : 'Delivery address'}
              actions={
                address && (
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={Copy}
                    onClick={() => {
                      navigator.clipboard?.writeText([address.name, address.line1, address.line2, address.town, address.postcode].filter(Boolean).join(', '));
                      toast({ title: 'Address copied', tone: 'success' });
                    }}
                  >
                    Copy
                  </Button>
                )
              }
            >
              {address ? (
                <address className="text-body not-italic text-fg">
                  {address.name}
                  {address.contact && address.contact !== address.name && (
                    <>
                      <br />
                      {address.contact}
                    </>
                  )}
                  <br />
                  {address.line1}
                  {address.line2 && (
                    <>
                      <br />
                      {address.line2}
                    </>
                  )}
                  <br />
                  {address.town}, {address.postcode}
                </address>
              ) : (
                <p className="text-caption text-muted">No address on this order.</p>
              )}
              <DefinitionList
                className="mt-3 border-t border-border pt-3"
                columns={1}
                items={[
                  order.delivery.collectionPoint && { label: 'Collection point', value: typeof order.delivery.collectionPoint === 'string' ? order.delivery.collectionPoint : order.delivery.collectionPoint.name },
                  { label: 'Service', value: [order.delivery.carrier, order.delivery.service].filter(Boolean).join(' · ') || '—' },
                  order.deliveryMethod === 'DELIVERY' && { label: 'Tracking number', value: order.delivery.trackingNumber ? <span className="font-mono text-meta">{order.delivery.trackingNumber}</span> : 'Not recorded' },
                ].filter(Boolean)}
              />
            </Panel>

            <NotesPanel order={order} onAdd={(text) => update(ordersService.addNote(order.id, text))} />
          </>
        }
      />

      <EditOrderDialog open={dialogs.is('edit')} onClose={dialogs.close} order={order} onSaved={onChange} />
      <FulfilmentDialog key={`${order.status}-${order.fulfilmentStatus}`} open={dialogs.is('status')} onClose={dialogs.close} order={order} onSaved={onChange} onDispatch={() => dialogs.open('dispatch')} />
      <DispatchDialog open={dialogs.is('dispatch')} onClose={dialogs.close} order={order} onSaved={onChange} />
      <TrackingDialog open={dialogs.is('tracking')} onClose={dialogs.close} order={order} onSaved={onChange} />
      <ActionDialog
        open={dialogs.is('confirm')}
        onClose={dialogs.close}
        title={`Confirm order ${order.orderNumber}`}
        description="Confirming accepts the order and starts fulfilment. The customer can no longer cancel it themselves."
        confirmLabel="Confirm order"
        noteLabel="Note for the history (optional)"
        onConfirm={({ note }) => update(ordersService.confirm(order.id, note || undefined))}
        successMessage="Order confirmed"
      />
      <ActionDialog
        open={dialogs.is('cancel')}
        onClose={dialogs.close}
        title={`Cancel order ${order.orderNumber}`}
        description="Cancelling puts the stock back on the shelf and emails the customer. It does not refund a paid order: do that from Refunds."
        confirmLabel="Cancel order"
        tone="danger"
        reasons={CANCEL_REASONS}
        reasonLabel="Cancellation reason"
        noteLabel="Note for the record (optional)"
        onConfirm={({ reason, note }) => update(ordersService.cancel(order.id, [reason, note].filter(Boolean).join(' · ').slice(0, 500)))}
        successMessage="Order cancelled"
      />
      <PackingSlipDialog open={dialogs.is('slip')} onClose={dialogs.close} order={order} />
    </>
  );
}

function DocumentRow({ icon: Icon, title, detail, href, onClick, actionIcon: ActionIcon, actionLabel = 'View' }) {
  return (
    <li className="flex items-center gap-3 rounded-md border border-border p-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-md bg-surface-2 text-muted">
        <Icon aria-hidden className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-body break-words text-fg">{title}</p>
        <p className="text-meta break-words text-muted">{detail}</p>
      </div>
      {(href || onClick) && (
        <Button variant="ghost" size="sm" href={href} onClick={onClick} icon={ActionIcon}>
          {actionLabel}
        </Button>
      )}
    </li>
  );
}

function NotesPanel({ order, onAdd }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Panel title="Internal staff notes" description="Hidden from the customer">
      {order.notes.length > 0 && (
        <ul className="mb-3 flex flex-col gap-3">
          {order.notes.map((n) => (
            <li key={n.id} className="rounded-md bg-surface-2 p-3 text-body">
              <p className="text-fg">{n.text}</p>
              <p className="mt-1 text-meta text-muted">
                {n.author} · {formatDateTime(n.at)}
              </p>
            </li>
          ))}
        </ul>
      )}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!text.trim()) return;
          setBusy(true);
          await onAdd(text.trim());
          setText('');
          setBusy(false);
        }}
        className="flex flex-col gap-2"
      >
        <TextArea label="Add note" value={text} onChange={(e) => setText(e.target.value)} placeholder="Add internal note (hidden from customer)…" rows={2} />
        <Button type="submit" variant="secondary" size="sm" icon={Send} loading={busy} disabled={!text.trim()} className="self-end">
          Add note
        </Button>
      </form>
    </Panel>
  );
}

function EditOrderDialog({ open, onClose, order, onSaved }) {
  const { toast } = useToast();
  const [qty, setQty] = useState(() => Object.fromEntries(order.lines.map((l) => [l.productId, String(l.quantity)])));
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const changed = order.lines.some((l) => String(l.quantity) !== qty[l.productId]);

  async function save() {
    if (!reason.trim()) {
      setError('Give a reason for the change. It is kept in the order history.');
      return;
    }
    setBusy(true);
    try {
      const next = await ordersService.editLines(order.id, order.lines.map((l) => ({ productId: l.productId, quantity: Number(qty[l.productId]) || 0 })), reason.trim());
      onSaved(next);
      toast({ title: 'Order updated', description: `New total ${formatMoney(next.totalIncVat)}`, tone: 'success' });
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={() => !busy && onClose()}
      size="drawer-lg"
      title={`Edit order ${order.orderNumber}`}
      description={`${humanize(order.status)} · ${humanize(order.paymentStatus)}. Product and price edits lock once an order is dispatched; use returns or credit notes after that.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={save} loading={busy} disabled={!changed}>
            Save changes
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 pb-2">
        <ul className="flex flex-col divide-y divide-border rounded-md border border-border">
          {order.lines.map((l) => (
            <li key={l.productId} className="flex items-center gap-3 p-3">
              <ProductCell name={l.name} sku={l.sku} src={l.imageUrl} detail={`${formatMoney(l.unitPriceExVat)} each`} truncate className="flex-1 text-body" />
              <TextField
                label={`Quantity of ${l.name}`}
                className="w-24 [&_label]:sr-only"
                type="number"
                min={0}
                inputMode="numeric"
                value={qty[l.productId]}
                onChange={(e) => setQty((q) => ({ ...q, [l.productId]: e.target.value }))}
              />
            </li>
          ))}
        </ul>
        <p className="text-caption text-muted">Totals are recalculated when you save. A higher total is added to the outstanding balance.</p>
        <TextField label="Reason for change" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Site electrician requested 4 extra downlights before dispatch." error={error ?? undefined} />
      </div>
    </Dialog>
  );
}

function FulfilmentDialog({ open, onClose, order, onSaved, onDispatch }) {
  const options = orderActions(order).nextFulfilmentSteps;
  const [next, setNext] = useState(options[0] ?? '');
  const collection = order.deliveryMethod === 'COLLECTION';
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title={`Update fulfilment · ${order.orderNumber}`}
      description={
        collection
          ? 'Collection orders move Pending → Processing → Ready for collection → Collected. The customer is emailed when it is ready, delayed or collected.'
          : 'Delivery orders move Pending → Processing → Dispatched → Delivered. The customer is emailed when it is dispatched, delayed or delivered.'
      }
      confirmLabel="Update fulfilment"
      noteLabel={next === 'DELAYED' ? 'Reason for the delay' : 'Note (optional)'}
      noteRequired={next === 'DELAYED'}
      onConfirm={async ({ note }) => {
        if (next === 'DISPATCHED') {
          onClose();
          onDispatch();
          return;
        }
        onSaved(await ordersService.fulfil(order.id, next, note || undefined));
      }}
      successMessage={next === 'DISPATCHED' ? undefined : 'Fulfilment updated'}
    >
      <SelectField label="Next step" value={next} onChange={(e) => setNext(e.target.value)} options={options.map((s) => ({ value: s, label: humanize(s) }))} />
    </ActionDialog>
  );
}

/** Carriers to choose from, with the order's own when it is another one. */
const carrierOptions = (current) => [...new Set([...CARRIERS, current].filter(Boolean))].map((c) => ({ value: c, label: c }));

function TrackingDialog({ open, onClose, order, onSaved }) {
  const [carrier, setCarrier] = useState(order.delivery.carrier ?? CARRIERS[0]);
  const [tracking, setTracking] = useState(order.delivery.trackingNumber ?? '');
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title={`Tracking · ${order.orderNumber}`}
      description="The customer sees this on their order. No email is sent."
      confirmLabel="Save tracking"
      onConfirm={async () => {
        if (!tracking.trim()) throw new Error('Enter the tracking number.');
        onSaved(await ordersService.setTracking(order.id, { carrier, trackingNumber: tracking.trim() }));
      }}
      successMessage="Tracking saved"
    >
      <SelectField label="Carrier" value={carrier} onChange={(e) => setCarrier(e.target.value)} options={carrierOptions(order.delivery.carrier)} />
      <TextField label="Tracking number" value={tracking} onChange={(e) => setTracking(e.target.value)} maxLength={80} />
    </ActionDialog>
  );
}

export function DispatchDialog({ open, onClose, order, onSaved }) {
  const [carrier, setCarrier] = useState(order.delivery.carrier ?? CARRIERS[0]);
  const [tracking, setTracking] = useState('');
  const [parcels, setParcels] = useState(String(order.delivery.parcels ?? 1));
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      size="drawer"
      title={`Create shipment · ${order.orderNumber}`}
      description="The customer is emailed that the order is on its way. The tracking number is kept on the order."
      confirmLabel="Confirm dispatch and notify customer"
      onConfirm={async () => {
        if (!tracking.trim()) throw new Error('Enter the tracking number.');
        onSaved(await ordersService.dispatch(order.id, { carrier, trackingNumber: tracking.trim(), parcels }));
      }}
      successMessage="Order dispatched"
    >
      <SelectField label="UK delivery carrier" value={carrier} onChange={(e) => setCarrier(e.target.value)} options={carrierOptions(order.delivery.carrier)} />
      <TextField label="Tracking number" value={tracking} onChange={(e) => setTracking(e.target.value)} placeholder="1550 8492 0199 8" />
      <TextField label="Parcels" type="number" min={1} value={parcels} onChange={(e) => setParcels(e.target.value)} />
      <ul className="flex flex-col divide-y divide-border rounded-md border border-border text-body">
        {order.lines.map((l) => (
          <li key={l.lineNumber ?? l.productId} className="flex justify-between gap-3 p-3">
            <span className="min-w-0 truncate">{l.name}</span>
            <span className="shrink-0 tabular-nums text-muted">× {formatInteger(l.quantity)}</span>
          </li>
        ))}
      </ul>
    </ActionDialog>
  );
}

/** Delivery note and packing slip (design 172): prices hidden, printable. */
export function PackingSlipDialog({ open, onClose, order }) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title={`Delivery note · ${deliveryNoteNumber(order)}`}
      description="Prices are left off for site delivery."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button icon={Printer} onClick={() => window.print()}>
            Print
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 pb-2 font-document">
        {order.delivery.address && (
          <div>
            <p className="text-body text-fg">{order.delivery.address.name}</p>
            <p className="text-caption text-muted">
              {[order.delivery.address.line1, order.delivery.address.line2, order.delivery.address.town, order.delivery.address.postcode].filter(Boolean).join(', ')}
            </p>
          </div>
        )}
        <table className="w-full text-body">
          <caption className="sr-only">Items to pack</caption>
          <thead>
            <tr className="border-b border-border text-left text-meta text-muted">
              <th scope="col" className="py-2 font-semibold">SKU</th>
              <th scope="col" className="py-2 font-semibold">Product</th>
              <th scope="col" className="py-2 text-right font-semibold">Qty</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {order.lines.map((l) => (
              <tr key={l.lineNumber ?? l.productId}>
                <td className="py-2 font-mono text-meta">{l.sku}</td>
                <td className="py-2"><ProductCell name={l.name} src={l.imageUrl} /></td>
                <td className="py-2 text-right tabular-nums">{formatInteger(l.quantity)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-caption text-muted">
          {order.deliveryMethod === 'COLLECTION' ? 'Trade counter collection' : `Courier: ${order.delivery.carrier ?? 'not recorded'}`}
          {order.delivery.parcels ? ` · ${order.delivery.parcels} parcel(s)` : ''} · Order {order.orderNumber}
        </p>
      </div>
    </Dialog>
  );
}
