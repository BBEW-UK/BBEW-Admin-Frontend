'use client';

import { CheckCircle2, Clock, ExternalLink, PackageCheck } from 'lucide-react';
import { useLayoutEffect, useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { ActionDialog } from '@/components/screens/ActionDialog';
import { CustomerCell, dateTime, money } from '@/components/screens/cells';
import { ListScreen } from '@/components/screens/ListScreen';
import { ProductCell } from '@/components/screens/ProductCell';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { TextField } from '@/components/ui/Field';
import { DefinitionList, Timeline } from '@/components/ui/Panel';
import { Skeleton } from '@/components/ui/States';
import { errorMessage } from '@/lib/api/errors';
import { useAuth } from '@/lib/auth/AuthProvider';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { formatInteger, formatMoney } from '@/lib/format';
import { orderActions, ordersService } from '@/lib/services/orders';

import { fulfilmentEvents } from './DeliveryView';

/** Counter steps, grouped from the API's fulfilment status. */
const GROUPS = {
  PREPARE: (o) => o.status === 'CONFIRMED' && ['PENDING', 'PROCESSING'].includes(o.fulfilmentStatus),
  DELAYED: (o) => o.fulfilmentStatus === 'DELAYED',
  READY: (o) => o.fulfilmentStatus === 'READY_FOR_COLLECTION',
  COLLECTED: (o) => o.fulfilmentStatus === 'COLLECTED',
};
const TABS = [
  { value: 'PREPARE', label: 'To prepare' },
  { value: 'DELAYED', label: 'Delayed' },
  { value: 'READY', label: 'Ready for collection' },
  { value: 'COLLECTED', label: 'Collected' },
];

const CARDS = [
  { id: 'prepare', label: 'To prepare', value: (d) => d.toPrepare, caption: () => 'Confirmed, not ready yet', href: '/orders/collection?tab=PREPARE' },
  { id: 'delayed', label: 'Delayed', value: (d) => d.delayed, caption: () => 'Customer emailed about the delay', href: '/orders/collection?tab=DELAYED' },
  { id: 'ready', label: 'Ready for collection', value: (d) => d.ready, caption: () => 'Waiting at the trade counter', href: '/orders/collection?tab=READY' },
  { id: 'collected', label: 'Collected', value: (d) => d.collected, caption: () => 'Completed orders', href: '/orders/collection?tab=COLLECTED' },
];

const columns = [
  { key: 'order', header: 'Order', primary: true, cell: (o) => <span className="whitespace-nowrap">{o.orderNumber}</span> },
  { key: 'customer', header: 'Customer', mobile: 'subtitle', cell: (o) => <CustomerCell customer={o.customer} /> },
  { key: 'placed', header: 'Placed', cell: (o) => dateTime(o.placedAt) },
  { key: 'payment', header: 'Payment', cell: (o) => <StatusBadge status={o.paymentStatus} /> },
  { key: 'fulfilment', header: 'Collection', mobile: 'end', cell: (o) => <StatusBadge status={o.fulfilmentStatus} /> },
  { key: 'total', header: 'Total inc. VAT', align: 'right', mobile: 'end', cell: (o) => money(o.totalIncVat) },
];

/** Confirmed and completed collection orders: a placed order is confirmed on its own page first. */
async function collectionOrders(q) {
  const rows = await ordersService.list({ q, filters: { deliveryMethod: 'COLLECTION' } });
  return rows.filter((o) => o.status === 'CONFIRMED' || o.status === 'COMPLETED');
}

/** Click & Collect: collection orders for the counter, from preparing to handing over. */
export function CollectionView() {
  const { can } = useAuth();
  const { toast } = useToast();
  const [open, setOpen] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [busy, setBusy] = useState(false);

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

  async function markReady() {
    setBusy(true);
    try {
      changed(await ordersService.fulfil(open.id, 'READY_FOR_COLLECTION'));
      toast({ title: 'Marked ready for collection', tone: 'success' });
    } catch (error) {
      toast({ title: 'Could not update the order', description: errorMessage(error), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  }

  const loading = open && !open.lines;
  const next = open && can(PERMISSIONS.ORDERS_EDIT) ? orderActions(open).nextFulfilmentSteps : [];
  const point = open?.delivery.collectionPoint;

  return (
    <>
      <ListScreen
        back={{ href: '/orders', label: 'Back to orders' }}
        id="collection"
        eyebrow="Trade counter"
        title="Click & Collect"
        description="Confirmed orders the customer collects from the store. Open an order to mark it ready, then collected, which completes the order."
        kpis={{ label: 'Collection summary', cards: CARDS, load: ordersService.collectionSummary }}
        tabs={TABS}
        tabLabel="Collection step"
        load={async ({ tab, q }) => (await collectionOrders(q)).filter((o) => tab === 'ALL' || GROUPS[tab]?.(o))}
        counts={async ({ q }) => {
          const all = await collectionOrders(q);
          return Object.fromEntries([['ALL', all.length], ...TABS.map((t) => [t.value, all.filter(GROUPS[t.value]).length])]);
        }}
        searchPlaceholder="Search order, customer or PO reference…"
        columns={columns}
        onRowOpen={openRow}
        caption="Collection orders"
        reloadKey={reloadKey}
      />

      <Dialog
        open={Boolean(open)}
        onClose={() => setOpen(null)}
        size="drawer"
        title={open ? `Collection · ${open.orderNumber}` : 'Collection'}
        description={open ? open.customer.company || open.customer.name : undefined}
        footer={
          next.length > 0 && (
            <>
              {next.includes('DELAYED') && (
                <Button variant="secondary" icon={Clock} onClick={() => setDialog('delay')} disabled={loading || busy}>
                  Mark delayed
                </Button>
              )}
              {next.includes('READY_FOR_COLLECTION') && (
                <Button icon={PackageCheck} onClick={markReady} loading={busy} disabled={loading}>
                  Ready for collection
                </Button>
              )}
              {next.includes('COLLECTED') && (
                <Button icon={CheckCircle2} onClick={() => setDialog('collected')} disabled={loading}>
                  Mark collected
                </Button>
              )}
            </>
          )
        }
      >
        {open && (
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap gap-1.5">
              <StatusBadge status={open.status} />
              <StatusBadge status={open.fulfilmentStatus} />
              <StatusBadge status={open.paymentStatus} />
            </div>
            <DefinitionList
              items={[
                { label: 'Customer', value: open.customer.name },
                open.customer.phone && { label: 'Phone', value: open.customer.phone },
                open.poReference && { label: 'PO reference', value: open.poReference },
                { label: 'Total inc. VAT', value: formatMoney(open.totalIncVat) },
                point && { label: 'Collection point', value: point.name },
              ].filter(Boolean)}
            />
            <div>
              <h3 className="mb-2 text-h5 text-fg">Items to hand over</h3>
              {loading ? (
                <Skeleton className="h-24" />
              ) : (
                <ul className="flex flex-col divide-y divide-border rounded-md border border-border text-body">
                  {open.lines.map((l) => (
                    <li key={l.lineNumber ?? l.productId} className="flex justify-between gap-3 p-3">
                      <ProductCell name={l.name} sku={l.sku} src={l.imageUrl} />
                      <span className="shrink-0 tabular-nums text-muted">× {formatInteger(l.quantity)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h3 className="mb-2 text-h5 text-fg">Collection history</h3>
              {loading ? <Skeleton className="h-32" /> : <Timeline label="Collection history" items={fulfilmentEvents(open)} />}
            </div>
            <Button variant="secondary" size="sm" icon={ExternalLink} href={`/orders/view?id=${open.id}`} className="self-start">
              Open order
            </Button>
          </div>
        )}
      </Dialog>

      {open?.lines && (
        <>
          <CollectedDialog key={`collected-${open.id}`} open={dialog === 'collected'} onClose={() => setDialog(null)} order={open} onSaved={changed} />
          <ActionDialog
            key={`delay-${open.id}`}
            open={dialog === 'delay'}
            onClose={() => setDialog(null)}
            title={`Mark delayed · ${open.orderNumber}`}
            description="The customer is emailed about the delay and can see the reason."
            confirmLabel="Mark delayed"
            noteLabel="Reason for the delay"
            noteRequired
            onConfirm={async ({ note }) => changed(await ordersService.fulfil(open.id, 'DELAYED', note))}
            successMessage="Marked delayed"
          />
        </>
      )}
    </>
  );
}

/** Handing over is final (the order completes), so it is confirmed with the collector's name. */
function CollectedDialog({ open, onClose, order, onSaved }) {
  const [name, setName] = useState('');
  useLayoutEffect(() => () => setName(''), []);
  const close = () => {
    setName('');
    onClose();
  };
  return (
    <ActionDialog
      open={open}
      onClose={close}
      title={`Confirm collection · ${order.orderNumber}`}
      description="This completes the order and cannot be undone. The customer is emailed."
      confirmLabel="Confirm collection"
      onConfirm={async () => {
        if (!name.trim()) throw new Error('Enter the name of the person collecting.');
        onSaved(await ordersService.fulfil(order.id, 'COLLECTED', `Collected by ${name.trim()}`));
      }}
      successMessage="Marked collected"
    >
      <TextField
        label="Collected by"
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={120}
        autoComplete="off"
        hint="Saved in the order history, which the customer can see."
      />
    </ActionDialog>
  );
}
