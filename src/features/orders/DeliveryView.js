'use client';

import { CheckCircle2, ExternalLink, PackageCheck, PoundSterling, Printer, Truck } from 'lucide-react';
import { useLayoutEffect, useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { CustomerCell, dateTime, statusOptions } from '@/components/screens/cells';
import { ExportButton } from '@/components/screens/ExportDialog';
import { ListScreen } from '@/components/screens/ListScreen';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Stacked } from '@/components/ui/DataTable';
import { Dialog } from '@/components/ui/Dialog';
import { TextField } from '@/components/ui/Field';
import { DefinitionList, Timeline } from '@/components/ui/Panel';
import { Skeleton } from '@/components/ui/States';
import { errorMessage, fieldErrors } from '@/lib/api/errors';
import { useAuth } from '@/lib/auth/AuthProvider';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { formatDateTime, formatMoney, humanize } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { FULFILMENT_METHODS, orderActions, ordersService } from '@/lib/services/orders';

import { orderExportGroups } from './OrdersView';
import { DispatchDialog, PackingSlipDialog } from './OrderDetail';

/** Fulfilment tabs (design 50), grouped from the API's fulfilment status. Placed and cancelled orders are not in fulfilment. */
const GROUPS = {
  AWAITING: (o) => o.status === 'CONFIRMED' && o.fulfilmentStatus === 'PENDING',
  PROCESSING: (o) => o.fulfilmentStatus === 'PROCESSING',
  DELAYED: (o) => o.fulfilmentStatus === 'DELAYED',
  DISPATCHED: (o) => ['DISPATCHED', 'READY_FOR_COLLECTION'].includes(o.fulfilmentStatus),
  DELIVERED: (o) => ['DELIVERED', 'COLLECTED'].includes(o.fulfilmentStatus),
};
const TABS = [
  { value: 'AWAITING', label: 'Awaiting fulfilment' },
  { value: 'PROCESSING', label: 'Processing' },
  { value: 'DELAYED', label: 'Delayed' },
  { value: 'DISPATCHED', label: 'Dispatched or ready' },
  { value: 'DELIVERED', label: 'Delivered or collected' },
];
const inFulfilment = (o) => o.status === 'CONFIRMED' || o.status === 'COMPLETED';

const CARDS = [
  { id: 'awaiting', label: 'Awaiting fulfilment', tone: 'accent', value: (d) => d.awaiting, caption: () => 'Confirmed, not started', href: '/orders/delivery?tab=AWAITING' },
  { id: 'processing', label: 'Processing', value: (d) => d.processing, caption: () => 'Picking and packing', href: '/orders/delivery?tab=PROCESSING' },
  { id: 'delayed', label: 'Delayed', value: (d) => d.delayed, caption: () => 'Customer emailed about the delay', href: '/orders/delivery?tab=DELAYED' },
  { id: 'dispatched', label: 'Dispatched', value: (d) => d.dispatched, caption: () => 'With UK carriers', href: '/orders/delivery?tab=DISPATCHED' },
  { id: 'ready', label: 'Ready for collection', value: (d) => d.readyForCollection, caption: () => 'Waiting at the trade counter', href: '/orders/delivery?tab=DISPATCHED' },
  { id: 'delivered', label: 'Delivered or collected', value: (d) => d.delivered, caption: () => 'Completed orders', href: '/orders/delivery?tab=DELIVERED' },
  { id: 'missing', label: 'Tracking missing', value: (d) => d.trackingMissing, caption: () => 'Dispatched without tracking' },
  { id: 'onTime', label: 'UK on-time rate', tone: 'signature', value: (d) => d.onTimePercent, format: (v) => `${v}%`, caption: () => 'Sample figure' },
];

const columns = [
  { key: 'order', header: 'Order', primary: true, cell: (o) => `#${o.orderNumber}` },
  { key: 'customer', header: 'Customer', mobile: 'subtitle', cell: (o) => <CustomerCell customer={o.customer} /> },
  { key: 'method', header: 'Method', cell: (o) => (o.deliveryMethod === 'COLLECTION' ? 'Collection' : (o.delivery.service ?? 'Delivery')) },
  {
    key: 'carrier',
    header: 'Carrier and tracking',
    cell: (o) => <Stacked main={o.delivery.carrier ?? '—'} detail={o.delivery.trackingNumber ?? (o.deliveryMethod === 'DELIVERY' ? 'No tracking recorded' : 'Trade counter')} mono />,
  },
  { key: 'destination', header: 'Destination', cell: (o) => (o.delivery.address ? <Stacked main={o.delivery.address.town} detail={o.delivery.address.postcode} /> : '—') },
  { key: 'placed', header: 'Placed', cell: (o) => dateTime(o.placedAt) },
  { key: 'status', header: 'Order', cell: (o) => <StatusBadge status={o.status} /> },
  { key: 'fulfilment', header: 'Fulfilment', mobile: 'end', cell: (o) => <StatusBadge status={o.fulfilmentStatus} /> },
];

/** The one-click step the shipment drawer offers, from the order's next fulfilment steps. */
const QUICK_STEPS = {
  DELIVERED: { label: 'Mark delivered', icon: CheckCircle2, done: 'Marked delivered' },
  READY_FOR_COLLECTION: { label: 'Ready for collection', icon: PackageCheck, done: 'Marked ready for collection' },
  COLLECTED: { label: 'Mark collected', icon: CheckCircle2, done: 'Marked collected' },
};

/** Delivery and fulfilment, design 50: orders by fulfilment step, with the shipment drawer. */
export function DeliveryView() {
  const { can } = useAuth();
  const { toast } = useToast();
  const [open, setOpen] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const scope = (f) => ({ deliveryMethod: f.method });

  useLayoutEffect(
    () => () => {
      setOpen(null);
      setDialog(null);
    },
    [],
  );

  const changed = (o) => {
    setOpen(o);
    setReloadKey((k) => k + 1);
  };

  /** List rows from the API carry no lines or history: read the whole order for the drawer. */
  function openRow(row) {
    setOpen(row);
    if (row.lines) return;
    ordersService.get(row.id).then(
      (full) => setOpen((current) => (current?.id === full.id ? full : current)),
      (error) => toast({ title: 'Could not load the order', description: errorMessage(error), tone: 'danger' }),
    );
  }

  async function step(status) {
    setBusy(true);
    try {
      changed(await ordersService.fulfil(open.id, status));
      toast({ title: QUICK_STEPS[status].done, tone: 'success' });
    } catch (error) {
      toast({ title: 'Could not update fulfilment', description: errorMessage(error), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  }

  const next = open ? orderActions(open).nextFulfilmentSteps : [];
  const quick = next.find((s) => QUICK_STEPS[s]);
  const loading = open && !open.lines;

  return (
    <>
      <ListScreen
        back={{ href: '/orders', label: 'Back to orders' }}
        id="delivery"
        eyebrow="UK carrier logistics and dispatch"
        title="Delivery and fulfilment"
        description="Confirmed orders by fulfilment step: processing, delayed, dispatched or ready for collection, and delivered or collected. The customer is emailed at each step."
        actions={
          <>
            {can(PERMISSIONS.ORDERS_SETTINGS_EDIT) && (
              <Button variant="secondary" icon={PoundSterling} onClick={() => setDialog('charge')}>
                Delivery charge
              </Button>
            )}
            <ExportButton noun="shipments" fileName="bbew-shipments.csv" load={async () => (await ordersService.list({})).filter(inFulfilment)} groups={orderExportGroups} />
          </>
        }
        kpis={{ label: 'Fulfilment summary', cards: CARDS, load: ordersService.deliverySummary, initialCount: 4 }}
        tabs={TABS}
        tabLabel="Fulfilment step"
        load={async ({ tab, q, filters: f }) => (await ordersService.list({ q, filters: scope(f) })).filter(inFulfilment).filter((o) => tab === 'ALL' || GROUPS[tab]?.(o))}
        counts={async ({ q, filters: f }) => {
          const all = (await ordersService.list({ q, filters: scope(f) })).filter(inFulfilment);
          return Object.fromEntries([['ALL', all.length], ...TABS.map((t) => [t.value, all.filter(GROUPS[t.value]).length])]);
        }}
        searchPlaceholder="Search order, customer, postcode or tracking number…"
        filters={[{ key: 'method', label: 'Method', options: statusOptions(FULFILMENT_METHODS, 'Delivery or collection') }]}
        columns={columns}
        onRowOpen={openRow}
        caption="Orders in fulfilment"
        reloadKey={reloadKey}
      />

      <Dialog
        open={Boolean(open)}
        onClose={() => setOpen(null)}
        size="drawer"
        title={open ? `Shipment · #${open.orderNumber}` : 'Shipment'}
        description={
          open?.delivery.carrier
            ? `${open.delivery.carrier}${open.delivery.trackingNumber ? ` (${open.delivery.trackingNumber})` : ''}`
            : open?.deliveryMethod === 'COLLECTION'
              ? 'Trade counter collection'
              : 'No carrier recorded'
        }
        footer={
          open && (
            <>
              <Button variant="secondary" icon={Printer} onClick={() => setDialog('slip')} disabled={loading}>
                Delivery note
              </Button>
              {next.includes('DISPATCHED') ? (
                <Button icon={Truck} onClick={() => setDialog('dispatch')} disabled={loading}>
                  Create shipment
                </Button>
              ) : quick ? (
                <Button icon={QUICK_STEPS[quick].icon} onClick={() => step(quick)} loading={busy}>
                  {QUICK_STEPS[quick].label}
                </Button>
              ) : null}
            </>
          )
        }
      >
        {open && (
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap gap-1.5">
              <StatusBadge status={open.status} />
              <StatusBadge status={open.fulfilmentStatus} />
            </div>
            <div>
              <h3 className="mb-2 text-body font-medium text-fg">Fulfilment history</h3>
              {loading ? <Skeleton className="h-32" /> : <Timeline label="Fulfilment history" items={fulfilmentEvents(open)} />}
            </div>
            <DefinitionList
              items={[
                { label: 'Service', value: open.deliveryMethod === 'COLLECTION' ? 'Trade counter collection' : (open.delivery.service ?? 'Delivery') },
                open.delivery.parcels && { label: 'Parcels', value: open.delivery.parcels },
                open.delivery.estimatedAt && { label: 'Estimated', value: formatDateTime(open.delivery.estimatedAt) },
                open.delivery.address && {
                  label: open.deliveryMethod === 'COLLECTION' ? 'Customer address' : 'Deliver to',
                  value: [open.delivery.address.name, open.delivery.address.line1, open.delivery.address.town, open.delivery.address.postcode].filter(Boolean).join(', '),
                  wide: true,
                },
              ].filter(Boolean)}
            />
            <Button variant="secondary" size="sm" icon={ExternalLink} href={`/orders/view?id=${open.id}`} className="self-start">
              Open order
            </Button>
          </div>
        )}
      </Dialog>

      {open?.lines && (
        <>
          <DispatchDialog key={`dispatch-${open.id}`} open={dialog === 'dispatch'} onClose={() => setDialog(null)} order={open} onSaved={changed} />
          <PackingSlipDialog open={dialog === 'slip'} onClose={() => setDialog(null)} order={open} />
        </>
      )}
      <DeliveryChargeDialog open={dialog === 'charge'} onClose={() => setDialog(null)} />
    </>
  );
}

/** Fulfilment steps from the order history, newest first. */
function fulfilmentEvents(o) {
  const events = o.timeline.filter((t) => t.label.startsWith('Fulfilment') || t.label.startsWith('Order'));
  return [...events].reverse().map((t, i) => ({
    label: t.label.startsWith('Fulfilment: ') ? humanize(t.label.slice('Fulfilment: '.length).replace(/ /g, '_')) : t.label,
    detail: t.note,
    meta: `${formatDateTime(t.at)} · ${t.by}`,
    state: i === 0 ? 'current' : 'done',
  }));
}

/** The delivery charge (orders_settings:EDIT): one flat rate ex. VAT, free over a basket value. */
function DeliveryChargeDialog({ open, onClose }) {
  const { toast } = useToast();
  const settings = useResource(() => (open ? ordersService.deliverySettings() : Promise.resolve(null)), [open]);
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const values = form ?? (settings.data ? { flatRateNet: settings.data.flatRateNet, freeOverNet: settings.data.freeOverNet ?? '' } : null);

  useLayoutEffect(() => {
    if (!open) return undefined;
    return () => {
      setForm(null);
      setErrors({});
    };
  }, [open]);

  async function save() {
    const next = {};
    if (!/^\d+(\.\d{1,2})?$/.test(values.flatRateNet.trim())) next.flatRateNet = 'Enter the charge in pounds, like 9.95.';
    if (values.freeOverNet.trim() && !/^\d+(\.\d{1,2})?$/.test(values.freeOverNet.trim())) next.freeOverNet = 'Enter an amount in pounds, or leave it blank.';
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      await ordersService.saveDeliverySettings({ flatRateNet: values.flatRateNet.trim(), freeOverNet: values.freeOverNet.trim() || null });
      toast({ title: 'Delivery charge saved', description: 'New baskets and checkouts use it straight away.', tone: 'success' });
      onClose();
    } catch (error) {
      const fields = fieldErrors(error);
      if (Object.keys(fields).length) setErrors(fields);
      else toast({ title: 'Could not save the delivery charge', description: errorMessage(error), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={() => !busy && onClose()}
      size="md"
      title="Delivery charge"
      description="One flat charge for UK delivery, before VAT. Collection is always free."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={save} loading={busy} disabled={!values}>
            Save delivery charge
          </Button>
        </>
      }
    >
      {settings.error ? (
        <p className="text-body text-danger">{errorMessage(settings.error)}</p>
      ) : values ? (
        <div className="flex flex-col gap-4 pb-2">
          <TextField
            label="Delivery charge (£, ex. VAT)"
            inputMode="decimal"
            value={values.flatRateNet}
            onChange={(e) => setForm({ ...values, flatRateNet: e.target.value })}
            error={errors.flatRateNet}
            hint={values.flatRateNet && /^\d+(\.\d{1,2})?$/.test(values.flatRateNet) ? `${formatMoney(values.flatRateNet)} plus VAT on each delivered order` : undefined}
          />
          <TextField
            label="Free delivery over (£, ex. VAT)"
            inputMode="decimal"
            value={values.freeOverNet}
            onChange={(e) => setForm({ ...values, freeOverNet: e.target.value })}
            error={errors.freeOverNet}
            hint="Leave blank to always charge delivery."
          />
        </div>
      ) : (
        <Skeleton className="h-32" />
      )}
    </Dialog>
  );
}
