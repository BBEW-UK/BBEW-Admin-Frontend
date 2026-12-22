'use client';

import { CheckCircle2, CreditCard, Plus, Truck } from 'lucide-react';
import { useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { money, CustomerCell, CustomerTypeBadge, customerTypeOptions, dateTime, statusOptions, statusTabs } from '@/components/screens/cells';
import { ExportButton } from '@/components/screens/ExportDialog';
import { ListScreen } from '@/components/screens/ListScreen';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ColumnChart, MeterList } from '@/components/ui/Charts';
import { Stacked } from '@/components/ui/DataTable';
import { Panel } from '@/components/ui/Panel';
import { Skeleton } from '@/components/ui/States';
import { formatInteger, formatMoney, formatPercent } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { FULFILMENT_METHODS, FULFILMENT_STATUSES, ORDER_STATUSES, orderActions, ordersService, PAYMENT_STATUSES } from '@/lib/services/orders';

/** Status tabs follow the API's order status; fulfilment is a filter (decision 19 Dec 2026). */
const TAB_LABELS = { PLACED: 'Placed', CONFIRMED: 'Confirmed', COMPLETED: 'Completed', CANCELLED: 'Cancelled' };

const quantityOf = (o) => (o.lines ? o.lines.reduce((n, l) => n + l.quantity, 0) : null);

export const orderColumns = [
  { key: 'order', header: 'Order', primary: true, cell: (o) => `#${o.orderNumber}` },
  { key: 'placed', header: 'Placed', mobile: 'subtitle', cell: (o) => dateTime(o.placedAt) },
  { key: 'customer', header: 'Customer', cell: (o) => <CustomerCell customer={o.customer} /> },
  { key: 'type', header: 'Type', cell: (o) => <CustomerTypeBadge type={o.customer.type} /> },
  {
    key: 'products',
    header: 'Products',
    cell: (o) =>
      o.lines ? (
        <Stacked main={o.lines[0]?.name} detail={o.lines.length > 1 ? `+ ${o.lines.length - 1} more` : `Qty ${o.lines[0]?.quantity}`} />
      ) : (
        `${formatInteger(o.lineCount)} ${o.lineCount === 1 ? 'product' : 'products'}`
      ),
    className: 'max-w-56',
  },
  { key: 'qty', header: 'Qty', align: 'right', cell: (o) => (o.lines ? formatInteger(quantityOf(o)) : '—') },
  { key: 'total', header: 'Total inc. VAT', align: 'right', mobile: 'end', cell: (o) => money(o.totalIncVat) },
  { key: 'payment', header: 'Payment', cell: (o) => <StatusBadge status={o.paymentStatus} /> },
  { key: 'status', header: 'Order status', mobile: 'end', cell: (o) => <StatusBadge status={o.status} /> },
  { key: 'fulfilment', header: 'Fulfilment', cell: (o) => <StatusBadge status={o.fulfilmentStatus} label={o.deliveryMethod === 'COLLECTION' && o.fulfilmentStatus === 'PENDING' ? 'Pending (collection)' : undefined} /> },
  { key: 'invoice', header: 'Invoice', cell: (o) => (o.invoiceNumber ? <span className="font-mono text-meta">{o.invoiceNumber}</span> : <span className="text-subtle">Not issued</span>) },
];

export const orderExportGroups = [
  { id: 'id', label: 'Order ID and date', required: true, columns: [{ label: 'Order', value: (o) => o.orderNumber }, { label: 'Placed', value: (o) => o.placedAt }] },
  { id: 'customer', label: 'Customer', columns: [{ label: 'Customer', value: (o) => o.customer.name }, { label: 'Company', value: (o) => o.customer.company }, { label: 'Customer type', value: (o) => o.customer.type }] },
  { id: 'money', label: 'Subtotal, VAT and total', columns: [{ label: 'Subtotal ex VAT', value: (o) => o.subtotalExVat }, { label: 'Discount ex VAT', value: (o) => o.discountExVat }, { label: 'Delivery ex VAT', value: (o) => o.deliveryExVat }, { label: 'VAT', value: (o) => o.vatAmount }, { label: 'Total inc VAT', value: (o) => o.totalIncVat }] },
  { id: 'payment', label: 'Payment and invoice', columns: [{ label: 'Payment method', value: (o) => o.paymentMethod }, { label: 'Payment status', value: (o) => o.paymentStatus }, { label: 'Invoice', value: (o) => o.invoiceNumber }] },
  { id: 'delivery', label: 'Status and fulfilment', columns: [{ label: 'Order status', value: (o) => o.status }, { label: 'Fulfilment status', value: (o) => o.fulfilmentStatus }, { label: 'Method', value: (o) => o.deliveryMethod }, { label: 'Carrier', value: (o) => o.delivery.carrier }, { label: 'Tracking', value: (o) => o.delivery.trackingNumber }] },
];

const KPI_CARDS = [
  { id: 'total', label: 'Total orders', tone: 'accent', value: (d) => d.total, caption: (d) => `${formatInteger(d.placed + d.confirmed)} open`, href: '/orders' },
  { id: 'placed', label: 'Placed orders', value: (d) => d.placed, caption: () => 'Awaiting confirmation', href: '/orders?tab=PLACED' },
  { id: 'confirmed', label: 'Confirmed orders', value: (d) => d.confirmed, caption: () => 'Being fulfilled', href: '/orders?tab=CONFIRMED' },
  { id: 'processing', label: 'Processing', value: (d) => d.processing, caption: () => 'Picking and packing in warehouse' },
  { id: 'dispatched', label: 'Dispatched or ready', value: (d) => d.dispatched, caption: () => 'With the carrier or at the trade counter' },
  { id: 'delayed', label: 'Delayed', value: (d) => d.delayed, caption: () => 'Customer told of the delay' },
  { id: 'completed', label: 'Completed orders', value: (d) => d.completed, caption: (d) => `${formatPercent(d.completed, d.total)} of all orders`, href: '/orders?tab=COMPLETED' },
  { id: 'cancelled', label: 'Cancelled orders', value: (d) => d.cancelled, caption: (d) => `${formatPercent(d.cancelled, d.total)} cancellation rate`, href: '/orders?tab=CANCELLED' },
  { id: 'retail', label: 'Regular customer orders', value: (d) => d.retail, caption: (d) => `${formatPercent(d.retail, d.total)} of order volume` },
  { id: 'trade', label: 'Trade account orders', value: (d) => d.trade, caption: (d) => `${formatPercent(d.trade, d.total)} B2B volume` },
  { id: 'guest', label: 'Guest orders', value: (d) => d.guest, caption: (d) => `${formatPercent(d.guest, d.total)} guest checkout`, href: '/guest-orders' },
  { id: 'value', label: 'Total order value (inc. VAT)', tone: 'signature', value: (d) => d.totalValueIncVat, format: formatMoney, caption: () => 'Gross booked order value' },
  { id: 'average', label: 'Average order value', tone: 'accent', value: (d) => d.averageOrderValueIncVat, format: formatMoney, caption: (d) => `Across ${formatInteger(d.total - d.cancelled)} orders` },
];

/**
 * Orders list, designs 39–45. With `customerType="GUEST"` it is the guest orders screen
 * (designs 53–59): same table, scoped to guest checkouts.
 * @param {{ customerType?: 'GUEST' }} props
 */
export function OrdersView({ customerType } = {}) {
  const { toast } = useToast();
  const [reloadKey, setReloadKey] = useState(0);
  const guest = customerType === 'GUEST';
  const scope = (filters) => ({
    'customer.type': guest ? 'GUEST' : filters.customerType,
    paymentStatus: filters.paymentStatus,
    fulfilmentStatus: filters.fulfilmentStatus,
    deliveryMethod: filters.deliveryMethod,
  });
  const tabHref = (tab) => `${guest ? '/guest-orders' : '/orders'}${tab ? `?tab=${tab}` : ''}`;
  const kpiCards = (guest ? KPI_CARDS.filter((c) => !['retail', 'trade', 'guest'].includes(c.id)) : KPI_CARDS).map((c) =>
    c.href?.startsWith('/orders') ? { ...c, href: tabHref(c.href.split('tab=')[1]) } : c,
  );

  return (
    <ListScreen
      id={guest ? 'guest-orders' : 'orders'}
      eyebrow={guest ? 'Guest checkout' : 'Commerce management'}
      title={guest ? 'Guest orders' : 'Order management'}
      description={
        guest
          ? 'Orders placed through guest checkout. Order, payment and fulfilment status are tracked separately.'
          : 'Customer orders, Trade purchases, payments, fulfilment and deliveries. Order, payment and fulfilment status are tracked separately.'
      }
      actions={
        <>
          <Button variant="secondary" icon={CreditCard} href={guest ? '/guest-payments' : '/orders/payments'}>
            Payments
          </Button>
          {!guest && (
            <Button variant="secondary" icon={Truck} href="/orders/delivery">
              Delivery
            </Button>
          )}
          <ExportButton noun="orders" fileName={guest ? 'bbew-guest-orders.csv' : 'bbew-orders.csv'} load={() => ordersService.list({ filters: scope({}) })} groups={orderExportGroups} />
          {!guest && (
            <Button icon={Plus} href="/orders/new">
              Create order
            </Button>
          )}
        </>
      }
      kpis={{ label: 'Order summary', cards: kpiCards, load: () => ordersService.summary({ customerType }), initialCount: 4 }}
      insights={<OrderInsights reloadKey={reloadKey} customerType={customerType} />}
      tabs={statusTabs(ORDER_STATUSES, TAB_LABELS)}
      tabLabel="Order status"
      load={({ tab, q, filters }) => ordersService.list({ tab, q, filters: scope(filters) })}
      counts={({ q, filters }) => ordersService.counts({ q, filters: scope(filters) })}
      searchPlaceholder="Search order ID, customer, company, email, SKU or invoice…"
      filters={[
        ...(guest ? [] : [{ key: 'customerType', label: 'Customer type', options: customerTypeOptions }]),
        { key: 'paymentStatus', label: 'Payment status', options: statusOptions(PAYMENT_STATUSES, 'Any payment status') },
        { key: 'fulfilmentStatus', label: 'Fulfilment status', options: statusOptions(FULFILMENT_STATUSES, 'Any fulfilment status') },
        { key: 'deliveryMethod', label: 'Method', options: statusOptions(FULFILMENT_METHODS, 'Delivery or collection') },
      ]}
      columns={orderColumns}
      rowHref={(o) => `/orders/view?id=${o.id}`}
      caption="Orders"
      reloadKey={reloadKey}
      bulkActions={(rows, clear) => {
        const eligible = rows.filter((o) => orderActions(o).canConfirm);
        return (
          <Button
            size="sm"
            icon={CheckCircle2}
            disabled={eligible.length === 0}
            onClick={async () => {
              const results = await Promise.allSettled(eligible.map((o) => ordersService.confirm(o.id)));
              const failed = results.filter((r) => r.status === 'rejected').length;
              const skipped = rows.length - eligible.length;
              toast({
                title: `${eligible.length - failed} ${eligible.length - failed === 1 ? 'order' : 'orders'} confirmed`,
                description: [failed && `${failed} could not be confirmed.`, skipped && `${skipped} not placed, so left as they are.`].filter(Boolean).join(' ') || undefined,
                tone: failed ? 'warning' : 'success',
              });
              clear();
              setReloadKey((k) => k + 1);
            }}
          >
            Confirm {eligible.length} placed
          </Button>
        );
      }}
    />
  );
}

function OrderInsights({ reloadKey, customerType }) {
  const trend = useResource(() => ordersService.trend(30, { customerType }), [reloadKey, customerType]);
  const summary = useResource(() => ordersService.summary({ customerType }), [reloadKey, customerType]);
  const s = summary.data;
  // Live summaries have no customer-type split yet, so they show progress instead.
  const byStatus = Boolean(customerType) || s?.trade === null;
  return (
    <div className="mb-5 grid gap-4 lg:mb-6 lg:grid-cols-3">
      <Panel title="Orders per day" description="Last 30 days" className="lg:col-span-2">
        {trend.data ? <ColumnChart points={trend.data} caption="Orders per day, last 30 days" /> : <Skeleton className="h-52" />}
      </Panel>
      <Panel title={byStatus ? 'Order progress' : 'Order source'} description={customerType ? 'Share of guest orders' : byStatus ? 'Share of all orders' : 'Customer channel split'}>
        {s && byStatus ? (
          <MeterList
            label={customerType ? 'Guest orders by status' : 'Orders by status'}
            max={s.total}
            items={[
              { label: 'Completed', value: s.completed, caption: formatPercent(s.completed, s.total) },
              { label: 'In progress', value: s.placed + s.confirmed, caption: formatPercent(s.placed + s.confirmed, s.total) },
              { label: 'Cancelled', value: s.cancelled, caption: formatPercent(s.cancelled, s.total) },
            ]}
          />
        ) : s ? (
          <MeterList
            label="Orders by customer type"
            max={s.total}
            items={[
              { label: 'Trade accounts', value: s.trade, caption: formatPercent(s.trade, s.total) },
              { label: 'Regular customers', value: s.retail, caption: formatPercent(s.retail, s.total) },
              { label: 'Guests', value: s.guest, caption: formatPercent(s.guest, s.total) },
              { label: 'Completion rate', value: s.completed, caption: formatPercent(s.completed, s.total) },
            ]}
          />
        ) : (
          <Skeleton className="h-40" />
        )}
      </Panel>
    </div>
  );
}
