'use client';

import { CheckCircle2, Copy, FileText, PackageOpen, Pencil, Printer, Receipt, RotateCcw, Send, Truck, User, XCircle } from 'lucide-react';
import { useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { ActionDialog, useDialogs } from '@/components/screens/ActionDialog';
import { CustomerTypeBadge } from '@/components/screens/cells';
import { RecordColumns, RecordHeader, RecordLoader } from '@/components/screens/RecordScreen';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { SelectField, TextArea, TextField } from '@/components/ui/Field';
import { KpiCard } from '@/components/ui/KpiCards';
import { DefinitionList, MetaLine, Panel, Timeline, TotalsList } from '@/components/ui/Panel';
import { errorMessage } from '@/lib/api/errors';
import { formatDateTime, formatInteger, formatMoney, humanize } from '@/lib/format';
import { CANCEL_REASONS, canEditLines, CARRIERS, orderActions, ordersService } from '@/lib/services/orders';

/** Delivery note number from the order reference: O-000042 → DN-000042, BBEW-10482 → DN-10482. */
export const deliveryNoteNumber = (order) => `DN-${order.orderNumber.replace(/^[A-Z]+-/, '')}`;

/** The order's path: placed → confirmed → processing → dispatched/ready → delivered/collected. */
function lifecycleOf(order) {
  if (order.status === 'CANCELLED') return null;
  const collection = order.deliveryMethod === 'COLLECTION';
  const steps = [
    { label: 'Placed', match: 'Order placed' },
    { label: 'Confirmed', match: 'Order confirmed' },
    { label: 'Processing', match: 'Fulfilment: processing' },
    collection ? { label: 'Ready for collection', match: 'Fulfilment: ready for collection' } : { label: 'Dispatched', match: 'Fulfilment: dispatched' },
    collection ? { label: 'Collected', match: 'Fulfilment: collected' } : { label: 'Delivered', match: 'Fulfilment: delivered' },
  ];
  const f = order.fulfilmentStatus;
  const reached =
    order.status === 'PLACED' ? 0
      : ['DELIVERED', 'COLLECTED'].includes(f) ? 4
        : ['DISPATCHED', 'READY_FOR_COLLECTION'].includes(f) ? 3
          : ['PROCESSING', 'DELAYED'].includes(f) ? 2
            : 1;
  return steps.map((step, i) => {
    const event = [...order.timeline].reverse().find((t) => t.label.startsWith(step.match));
    const delayed = f === 'DELAYED' && i === 2;
    return {
      label: delayed ? 'Delayed' : step.label,
      state: i < reached || (i === reached && i === 4) ? 'done' : i === reached ? 'current' : 'upcoming',
      meta: i <= reached ? (event ? formatDateTime(event.at) : 'Done') : 'Upcoming',
      detail: delayed ? [...order.timeline].reverse().find((t) => t.label === 'Fulfilment: delayed')?.note : undefined,
    };
  });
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
  const lineCount = order.lines.reduce((n, l) => n + l.quantity, 0);
  const actions = orderActions(order);
  const editable = canEditLines(order);
  const update = (promise) => promise.then((next) => onChange(next));
  const lifecycle = lifecycleOf(order) ?? order.timeline.map((t) => ({ label: t.label, meta: `${formatDateTime(t.at)} · ${t.by}`, detail: t.note }));
  const address = order.delivery.address;
  const paid = order.amountPaid !== null && order.amountPaid !== undefined;

  return (
    <>
      <RecordHeader
        backHref="/orders"
        backLabel="Back to orders"
        eyebrow={order.channel === 'QUOTATION' ? `From quote ${order.quotationNumber}` : order.channel === 'MANUAL' ? 'Manual order' : 'Website order'}
        title={`Order #${order.orderNumber}`}
        badges={
          <>
            <StatusBadge status={order.status} />
            <StatusBadge status={order.fulfilmentStatus} label={`Fulfilment: ${humanize(order.fulfilmentStatus)}`} />
            <StatusBadge status={order.paymentStatus} label={`Payment: ${humanize(order.paymentStatus)}`} />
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
          <>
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
            {actions.canConfirm && (
              <Button icon={CheckCircle2} onClick={() => dialogs.open('confirm')}>
                Confirm order
              </Button>
            )}
          </>
        }
      />

      <section aria-label="Order figures" className="mb-5 grid grid-cols-2 gap-3 sm:gap-4 lg:mb-6 lg:grid-cols-6">
        {[
          { id: 'total', label: 'Order total', value: () => order.totalIncVat, format: formatMoney, tone: 'accent' },
          { id: 'skus', label: 'Products', value: () => `${order.lines.length} SKUs` },
          { id: 'qty', label: 'Total quantity', value: () => lineCount },
          { id: 'discount', label: 'Discount', value: () => `-${formatMoney(order.discountExVat)}` },
          { id: 'vat', label: 'VAT', value: () => order.vatAmount, format: formatMoney },
          { id: 'paid', label: 'Amount paid', value: () => order.amountPaid, format: formatMoney },
        ].map((card) => (
          <KpiCard key={card.id} card={card} data={order} />
        ))}
      </section>

      <RecordColumns
        main={
          <>
            <Panel title="Order lifecycle">
              <Timeline label="Order lifecycle" items={lifecycle} />
            </Panel>

            <Panel title="Ordered products" description="Prices as charged when the order was placed" flush>
              <div className="relative overflow-x-auto">
                <table className="w-full min-w-[40rem] text-body">
                  <caption className="sr-only">Ordered products</caption>
                  <thead>
                    <tr className="border-b border-border text-left text-meta text-muted">
                      <th scope="col" className="px-4 py-2.5 font-medium sm:px-5">Product</th>
                      <th scope="col" className="px-3 py-2.5 text-right font-medium">Qty</th>
                      <th scope="col" className="px-3 py-2.5 text-right font-medium">List</th>
                      <th scope="col" className="px-3 py-2.5 text-right font-medium">Unit</th>
                      <th scope="col" className="px-3 py-2.5 text-right font-medium">Discount</th>
                      <th scope="col" className="px-4 py-2.5 text-right font-medium sm:px-5">Line ex. VAT</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {order.lines.map((l) => (
                      <tr key={l.lineNumber ?? l.productId}>
                        <td className="px-4 py-3 sm:px-5">
                          <span className="block text-fg">{l.name}</span>
                          <span className="text-meta text-muted">
                            <span className="font-mono">{l.sku}</span>
                            {l.brand && ` · ${l.brand}`}
                            {l.promotionLabel && ` · ${l.promotionLabel}`}
                          </span>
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
                        { label: `Paid (${humanize(order.paymentMethod)})`, value: formatMoney(order.amountPaid), tone: 'success' },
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
                <DocumentRow icon={FileText} title={order.invoiceNumber ? `VAT invoice · ${order.invoiceNumber}` : 'VAT invoice'} detail={order.invoiceNumber ? `${humanize(order.paymentStatus)} · ${formatMoney(order.totalIncVat)}` : 'Not issued yet'} href={order.invoiceNumber ? `/invoices?q=${order.invoiceNumber}` : undefined} />
                <DocumentRow icon={Receipt} title="Payment receipt" detail={paid && order.amountPaid !== '0.00' ? `${humanize(order.paymentMethod)} · ${formatMoney(order.amountPaid)}` : 'No payment yet'} href={paid ? '/payments' : undefined} />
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
                {order.invoiceNumber && (
                  <Button variant="secondary" size="sm" href={`/credit-notes/new?order=${order.orderNumber}`}>
                    Issue credit note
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
      <ActionDialog
        open={dialogs.is('confirm')}
        onClose={dialogs.close}
        title={`Confirm order #${order.orderNumber}`}
        description="Confirming accepts the order and starts fulfilment. The customer can no longer cancel it themselves."
        confirmLabel="Confirm order"
        noteLabel="Note for the history (optional)"
        onConfirm={({ note }) => update(ordersService.confirm(order.id, note || undefined))}
        successMessage="Order confirmed"
      />
      <ActionDialog
        open={dialogs.is('cancel')}
        onClose={dialogs.close}
        title={`Cancel order #${order.orderNumber}`}
        description="Cancelling puts the stock back on the shelf and emails the customer. A paid order is refunded through the refund workflow."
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
        <p className="truncate text-body text-fg">{title}</p>
        <p className="truncate text-meta text-muted">{detail}</p>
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
      title={`Edit order #${order.orderNumber}`}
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
              <div className="min-w-0 flex-1">
                <p className="truncate text-body text-fg">{l.name}</p>
                <p className="text-meta text-muted">
                  {formatMoney(l.unitPriceExVat)} each · <span className="font-mono">{l.sku}</span>
                </p>
              </div>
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
      title={`Update fulfilment · #${order.orderNumber}`}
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

export function DispatchDialog({ open, onClose, order, onSaved }) {
  const [carrier, setCarrier] = useState(order.delivery.carrier ?? CARRIERS[0]);
  const [tracking, setTracking] = useState('');
  const [parcels, setParcels] = useState(String(order.delivery.parcels ?? 1));
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      size="drawer"
      title={`Create shipment · #${order.orderNumber}`}
      description="The customer is emailed that the order is on its way. Carrier and tracking are kept in the order history."
      confirmLabel="Confirm dispatch and notify customer"
      onConfirm={async () => {
        if (!tracking.trim()) throw new Error('Enter the tracking number.');
        onSaved(await ordersService.dispatch(order.id, { carrier, trackingNumber: tracking.trim(), parcels }));
      }}
      successMessage="Order dispatched"
    >
      <SelectField label="UK delivery carrier" value={carrier} onChange={(e) => setCarrier(e.target.value)} options={CARRIERS.map((c) => ({ value: c, label: c }))} />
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
              <th scope="col" className="py-2 font-medium">SKU</th>
              <th scope="col" className="py-2 font-medium">Product</th>
              <th scope="col" className="py-2 text-right font-medium">Qty</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {order.lines.map((l) => (
              <tr key={l.lineNumber ?? l.productId}>
                <td className="py-2 font-mono text-meta">{l.sku}</td>
                <td className="py-2">{l.name}</td>
                <td className="py-2 text-right tabular-nums">{formatInteger(l.quantity)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-caption text-muted">
          {order.deliveryMethod === 'COLLECTION' ? 'Trade counter collection' : `Courier: ${order.delivery.carrier ?? 'not recorded'}`}
          {order.delivery.parcels ? ` · ${order.delivery.parcels} parcel(s)` : ''} · Order #{order.orderNumber}
        </p>
      </div>
    </Dialog>
  );
}
