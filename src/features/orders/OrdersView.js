'use client';

import { CheckCircle2, CreditCard, Plus, Store, Truck } from 'lucide-react';
import { useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { money, CustomerCell, CustomerTypeBadge, customerTypeOptions, dateTime, statusOptions, statusTabs } from '@/components/screens/cells';
import { ProductThumbs } from '@/components/screens/ProductCell';
import { ExportButton } from '@/components/screens/ExportDialog';
import { ListScreen } from '@/components/screens/ListScreen';
import { PeriodExportButton } from '@/components/screens/PeriodExportButton';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { SeriesChart, MeterList } from '@/components/ui/Charts';
import { Stacked } from '@/components/ui/DataTable';
import { Panel } from '@/components/ui/Panel';
import { Skeleton } from '@/components/ui/States';
import { useAuth } from '@/lib/auth/AuthProvider';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { IS_MOCK } from '@/lib/config';
import { formatInteger, formatMoney } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { FULFILMENT_METHODS, FULFILMENT_STATUSES, isAdminOrder, ORDER_STATUSES, orderActions, ordersService, PAYMENT_STATUSES } from '@/lib/services/orders';

/** Status tabs follow the API's order status; fulfilment is a filter (decision 19 Dec 2026). */
const TAB_LABELS = { PLACED: 'Placed', CONFIRMED: 'Confirmed', COMPLETED: 'Completed', CANCELLED: 'Cancelled' };

const quantityOf = (o) => (o.lines ? o.lines.reduce((n, l) => n + l.quantity, 0) : null);

/**
 * The columns people act on come first (order, customer, date, the three statuses, total), so
 * they show without scrolling on a desktop. Phone cards leave out products, quantity and
 * invoice: they are one tap away on the order.
 */
export const orderColumns = [
  { key: 'order', header: 'Order', primary: true, cell: (o) => (
      <span className="flex flex-col items-start gap-1">
        <span className="text-link min-[360px]:whitespace-nowrap">{o.orderNumber}</span>
        {isAdminOrder(o) && <Badge tone="info">Created by admin</Badge>}
      </span>
    ),
  },
  { key: 'customer', header: 'Customer', cell: (o) => <CustomerCell customer={o.customer} />, className: 'max-w-52' },
  { key: 'placed', header: 'Placed', mobile: 'subtitle', cell: (o) => dateTime(o.placedAt) },
  { key: 'status', header: 'Order status', mobile: 'end', cell: (o) => <StatusBadge status={o.status} /> },
  { key: 'payment', header: 'Payment', cell: (o) => <StatusBadge status={o.paymentStatus} /> },
  { key: 'fulfilment', header: 'Fulfilment', cell: (o) => <StatusBadge status={o.fulfilmentStatus} label={o.deliveryMethod === 'COLLECTION' && o.fulfilmentStatus === 'PENDING' ? 'Pending (collection)' : undefined} /> },
  { key: 'total', header: 'Total inc. VAT', align: 'right', mobile: 'end', cell: (o) => money(o.totalIncVat) },
  { key: 'type', header: 'Type', cell: (o) => <CustomerTypeBadge type={o.customer.type} /> },
  {
    key: 'products',
    header: 'Products',
    mobile: 'hidden',
    cell: (o) =>
      o.lines ? (
        <span className="flex items-center gap-3">
          <ProductThumbs lines={o.lines} max={2} />
          <Stacked main={o.lines[0]?.name} detail={o.lines.length > 1 ? `+ ${o.lines.length - 1} more` : `Qty ${o.lines[0]?.quantity}`} />
        </span>
      ) : (
        `${formatInteger(o.lineCount)} ${o.lineCount === 1 ? 'product' : 'products'}`
      ),
    className: 'max-w-64',
  },
  { key: 'qty', header: 'Qty', align: 'right', mobile: 'hidden', cell: (o) => (o.lines ? formatInteger(quantityOf(o)) : '—') },
  // Live list rows carry no invoice number (the order's own page shows it).
  ...(IS_MOCK ? [{ key: 'invoice', header: 'Invoice', mobile: 'hidden', cell: (o) => (o.invoiceNumber ? <span className="font-mono text-meta whitespace-nowrap">{o.invoiceNumber}</span> : <span className="text-subtle">Not issued</span>) }] : []),
];

export const orderExportGroups = [
  { id: 'id', label: 'Order ID and date', required: true, columns: [{ label: 'Order', value: (o) => o.orderNumber }, { label: 'Placed', value: (o) => o.placedAt }] },
  { id: 'customer', label: 'Customer', columns: [{ label: 'Customer', value: (o) => o.customer.name }, { label: 'Company', value: (o) => o.customer.company }, { label: 'Customer type', value: (o) => o.customer.type }] },
  { id: 'money', label: 'Subtotal, VAT and total', columns: [{ label: 'Subtotal ex VAT', value: (o) => o.subtotalExVat }, { label: 'Discount ex VAT', value: (o) => o.discountExVat }, { label: 'Delivery ex VAT', value: (o) => o.deliveryExVat }, { label: 'VAT', value: (o) => o.vatAmount }, { label: 'Total inc VAT', value: (o) => o.totalIncVat }] },
  { id: 'payment', label: 'Payment and invoice', columns: [{ label: 'Payment method', value: (o) => o.paymentMethod }, { label: 'Payment status', value: (o) => o.paymentStatus }, { label: 'Invoice', value: (o) => o.invoiceNumber }] },
  { id: 'delivery', label: 'Status and fulfilment', columns: [{ label: 'Order status', value: (o) => o.status }, { label: 'Fulfilment status', value: (o) => o.fulfilmentStatus }, { label: 'Method', value: (o) => o.deliveryMethod }, { label: 'Carrier', value: (o) => o.delivery.carrier }, { label: 'Tracking', value: (o) => o.delivery.trackingNumber }] },
];

const KPI_CARDS = [
  { id: 'total', label: 'Total orders', value: (d) => d.total, caption: (d) => `${formatInteger(d.placed + d.confirmed)} open`, href: '/orders' },
  { id: 'placed', label: 'Placed orders', value: (d) => d.placed, caption: () => 'Awaiting confirmation', href: '/orders?tab=PLACED' },
  { id: 'confirmed', label: 'Confirmed orders', value: (d) => d.confirmed, caption: () => 'Being fulfilled', href: '/orders?tab=CONFIRMED' },
  { id: 'processing', label: 'Processing', value: (d) => d.processing, caption: () => 'Picking and packing in warehouse' },
  { id: 'dispatched', label: 'Dispatched or ready', value: (d) => d.dispatched, caption: () => 'With the carrier or at the trade counter' },
  { id: 'delayed', label: 'Delayed', value: (d) => d.delayed, caption: () => 'Customer told of the delay' },
  { id: 'completed', label: 'Completed orders', value: (d) => d.completed, caption: () => 'Delivered or collected', href: '/orders?tab=COMPLETED' },
  { id: 'cancelled', label: 'Cancelled orders', value: (d) => d.cancelled, caption: () => 'Not fulfilled', href: '/orders?tab=CANCELLED' },
  { id: 'retail', label: 'Regular customer orders', value: (d) => d.retail, caption: () => 'Retail accounts' },
  { id: 'trade', label: 'Trade account orders', value: (d) => d.trade, caption: () => 'Approved Trade accounts' },
  { id: 'guest', label: 'Guest orders', value: (d) => d.guest, caption: () => 'Guest checkout', href: '/guest-orders' },
  { id: 'value', label: 'Total order value (inc. VAT)', value: (d) => d.totalValueIncVat, format: formatMoney, caption: () => 'Gross booked order value' },
  { id: 'average', label: 'Average order value', value: (d) => d.averageOrderValueIncVat, format: formatMoney, caption: (d) => `Across ${formatInteger(d.total - d.cancelled)} orders` },
];

/**
 * Orders list, designs 39–45. With `customerType="GUEST"` it is the guest orders screen
 * (designs 53–59): same table, scoped to guest checkouts.
 * @param {{ customerType?: 'GUEST' }} props
 */
export function OrdersView({ customerType } = {}) {
  const { toast } = useToast();
  const { can } = useAuth();
  const [reloadKey, setReloadKey] = useState(0);
  const guest = customerType === 'GUEST';
  const scope = (filters) => ({
    'customer.type': guest ? 'GUEST' : filters.customerType,
    paymentStatus: filters.paymentStatus,
    fulfilmentStatus: filters.fulfilmentStatus,
    deliveryMethod: filters.deliveryMethod,
    channel: filters.channel,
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
          : 'Track payments, fulfilment and deliveries.'
      }
      actions={
        // Phones: an even two-by-two grid of buttons.
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
          <Button variant="secondary" icon={CreditCard} href={guest ? '/guest-payments' : '/orders/payments'}>
            Payments
          </Button>
          {!guest && (
            <Button variant="secondary" icon={Truck} href="/orders/delivery">
              Delivery
            </Button>
          )}
          {!guest && (
            <Button variant="secondary" icon={Store} href="/orders/collection">
              Click & Collect
            </Button>
          )}
          {IS_MOCK ? (
            <ExportButton noun="orders" fileName={guest ? 'bbew-guest-orders.csv' : 'bbew-orders.csv'} load={() => ordersService.list({ filters: scope({}) })} groups={orderExportGroups} />
          ) : (
            !guest && can(PERMISSIONS.ORDERS_EXPORT) && <PeriodExportButton noun="orders" fileName="bbew-orders.csv" download={ordersService.exportCsv} />
          )}
          {!guest && (
            <Button icon={Plus} href="/orders/new">
              Create order
            </Button>
          )}
        </div>
      }
      kpis={{ label: 'Order summary', cards: kpiCards, load: () => ordersService.summary({ customerType }), initialCount: 4 }}
      insights={<OrderInsights reloadKey={reloadKey} customerType={customerType} />}
      tabs={statusTabs(ORDER_STATUSES, TAB_LABELS)}
      tabLabel="Order status"
      load={({ tab, q, filters }) => ordersService.list({ tab, q, filters: scope(filters) })}
      counts={({ q, filters }) => ordersService.counts({ q, filters: scope(filters) })}
      searchPlaceholder="Search order, customer or SKU…"
      filters={[
        ...(guest ? [] : [{ key: 'customerType', label: 'Customer type', options: customerTypeOptions.map((o) => (o.value === 'ALL' ? { ...o, label: 'All customers' } : o)) }]),
        { key: 'paymentStatus', label: 'Payment status', options: statusOptions(PAYMENT_STATUSES, 'Any payment') },
        { key: 'fulfilmentStatus', label: 'Fulfilment status', options: statusOptions(FULFILMENT_STATUSES, 'Any fulfilment') },
        { key: 'deliveryMethod', label: 'Method', options: statusOptions(FULFILMENT_METHODS, 'Any method') },
        ...(IS_MOCK && !guest ? [{ key: 'channel', label: 'Created by', options: [{ value: 'ALL', label: 'Any source' }, { value: 'MANUAL', label: 'Created by admin' }, { value: 'WEBSITE', label: 'Website' }, { value: 'QUOTATION', label: 'From a quote' }] }] : []),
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
                description: [failed && `${failed} could not be confirmed.`, skipped && `${skipped} not paid or not newly placed, so left as they are.`].filter(Boolean).join(' ') || undefined,
                tone: failed ? 'warning' : 'success',
              });
              clear();
              setReloadKey((k) => k + 1);
            }}
          >
            Confirm {eligible.length} paid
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
    <div className="mb-5 grid grid-cols-1 gap-4 lg:mb-6 lg:grid-cols-3">
      <Panel title="Orders per day" description="Last 30 days" className="lg:col-span-2">
        {trend.data ? <SeriesChart points={trend.data} caption="Orders per day, last 30 days" /> : <Skeleton className="h-52" />}
      </Panel>
      <Panel title={byStatus ? 'Order progress' : 'Order source'} description={customerType ? 'Guest orders by status' : byStatus ? 'All orders by status' : 'Orders by customer type'}>
        {s && byStatus ? (
          <MeterList
            label={customerType ? 'Guest orders by status' : 'Orders by status'}
            max={s.total}
            items={[
              { label: 'Completed', value: s.completed },
              { label: 'In progress', value: s.placed + s.confirmed },
              { label: 'Cancelled', value: s.cancelled },
            ]}
          />
        ) : s ? (
          <MeterList
            label="Orders by customer type"
            max={s.total}
            items={[
              { label: 'Trade accounts', value: s.trade },
              { label: 'Regular customers', value: s.retail },
              { label: 'Guests', value: s.guest },
            ]}
          />
        ) : (
          <Skeleton className="h-40" />
        )}
      </Panel>
    </div>
  );
}
