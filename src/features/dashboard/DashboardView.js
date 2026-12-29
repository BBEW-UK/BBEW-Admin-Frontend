'use client';

import { ArrowRight, CalendarDays, ChevronRight, ClipboardCheck, ClipboardList, Package, PackageMinus, RefreshCw, ScrollText, ShoppingBasket, ShoppingCart, Truck } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { useRef, useState } from 'react';

import { PageHeader } from '@/components/layout/PageHeader';
import { TrendingPanels } from '@/components/screens/TrendingPanels';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { DataTable } from '@/components/ui/DataTable';
import { KpiGrid, TILE_TONES } from '@/components/ui/KpiCards';
import { MagneticButton } from '@/components/ui/MagneticButton';
import { NumberCounter } from '@/components/ui/NumberCounter';
import { Panel } from '@/components/ui/Panel';
import { ErrorState, Skeleton } from '@/components/ui/States';
import { ApiNotAvailableError } from '@/lib/api/errors';
import { useAuth } from '@/lib/auth/AuthProvider';
import { cn } from '@/lib/cn';
import { formatDate, formatDateTime, formatInteger, formatMoney, formatMoneyShort } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { dashboardService } from '@/lib/services/dashboard';
import { ordersService } from '@/lib/services/orders';

import { PeriodTotals, TradingOverview } from './TradingOverview';

const LOW_STOCK_HREF = '/inventory/stock?tab=LOW_STOCK';
const RECENT_ORDERS = 6;

/** "12 awaiting dispatch", with the number standing out. */
const counted = (n, text) => (
  <>
    <span className="font-semibold text-fg">{formatInteger(n)}</span> {text}
  </>
);

const ACTIVITY_CARDS = [
  { id: 'orders', label: 'Orders this week', icon: ShoppingCart, value: (d) => d.ordersThisWeek, caption: (d) => counted(d.awaitingDispatch, 'awaiting dispatch'), href: '/orders' },
  { id: 'quotations', label: 'Quotations', icon: ScrollText, value: (d) => d.quotations, caption: (d) => counted(d.quotationsAwaitingReply, 'awaiting reply'), href: '/quotations' },
  {
    id: 'baskets',
    label: 'Active baskets',
    icon: ShoppingBasket,
    iconTone: 'info',
    value: (d) => d.activeBaskets,
    caption: (d) => (
      <>
        <span className="font-semibold text-fg">{formatMoneyShort(d.basketValueIncVat)}</span> live value
      </>
    ),
    href: '/baskets',
  },
  {
    id: 'low-stock',
    label: 'Low stock alerts',
    icon: PackageMinus,
    iconTone: 'warning',
    value: (d) => d.lowStock,
    caption: (d) => `${formatInteger(d.outOfStock)} out of stock`,
    captionTone: 'danger',
    href: LOW_STOCK_HREF,
  },
];

const QUEUES = [
  { id: 'trade', label: 'Trade applications', detail: 'Awaiting approval', icon: ClipboardCheck, tone: 'warning', count: (q) => q.pendingTradeApplications, href: '/trade-applications', lead: true },
  { id: 'dispatch', label: 'Orders to dispatch', detail: 'Ready for fulfilment', icon: Truck, tone: 'info', count: (q) => q.ordersToDispatch, href: '/orders?tab=CONFIRMED' },
  { id: 'stock', label: 'Stock alerts', detail: 'Products to review', icon: PackageMinus, tone: 'danger', count: (q) => q.lowStockProducts, href: LOW_STOCK_HREF },
];

const ORDER_COLUMNS = [
  { key: 'order', header: 'Order', primary: true, cell: (o) => <span className="text-link">{o.orderNumber}</span> },
  { key: 'customer', header: 'Customer', mobile: 'subtitle', cell: (o) => <span className="font-semibold text-fg">{o.customer.name}</span> },
  { key: 'placed', header: 'Placed', mobile: 'subtitle', cell: (o) => <span className="whitespace-nowrap text-muted">{formatDateTime(o.placedAt)}</span> },
  { key: 'status', header: 'Status', mobile: 'end', cell: (o) => <StatusBadge status={o.status} /> },
  { key: 'total', header: 'Order total', align: 'right', mobile: 'end', cell: (o) => <span className="font-display text-amount">{formatMoneyShort(o.totalIncVat)}</span> },
];

export function DashboardView() {
  const { user } = useAuth();
  const reduceMotion = useReducedMotion();
  const [series, setSeries] = useState('revenue');
  const [period, setPeriod] = useState('month');
  const [reloadKey, setReloadKey] = useState(0);
  const tradingRef = useRef(null);

  const overview = useResource(() => dashboardService.overview(), [reloadKey]);
  const trading = useResource(() => dashboardService.trading(period), [period, reloadKey]);
  const queues = useResource(() => dashboardService.queues(), [reloadKey]);
  const recent = useResource(() => ordersService.list({ group: 'ALL' }), [reloadKey]);

  /** From a card: also brings the chart into view when it is off screen (phones). */
  function chart(id) {
    setSeries(id);
    const section = tradingRef.current;
    if (section && section.getBoundingClientRect().top > window.innerHeight * 0.6) {
      section.scrollIntoView({ block: 'start', behavior: reduceMotion ? 'auto' : 'smooth' });
    }
  }

  const headlineCards = [
    {
      id: 'revenue',
      label: 'Total revenue',
      tone: 'highlight',
      value: (d) => d.revenueIncVat,
      format: formatMoney,
      caption: () => 'Last 30 days, inc. VAT',
      selected: series === 'revenue',
      onSelect: () => chart('revenue'),
    },
    {
      id: 'customers',
      label: 'Total customers',
      value: (d) => d.customers,
      spark: (d) => d.customersTrend,
      caption: () => 'All accounts',
      selected: series === 'customers',
      onSelect: () => chart('customers'),
    },
    {
      id: 'trade',
      label: 'Trade accounts',
      icon: ClipboardCheck,
      value: (d) => d.tradeAccounts,
      caption: (d) => (
        <>
          <span className="mr-1 inline-grid h-6 min-w-6 place-items-center rounded-sm bg-warning-soft px-1.5 tabular-nums">{formatInteger(d.pendingTradeApplications)}</span>
          pending approval
        </>
      ),
      captionTone: 'warning',
      href: '/trade-applications',
    },
    {
      id: 'products',
      label: 'Products listed',
      icon: Package,
      value: (d) => d.products,
      caption: (d) => `${formatInteger(d.productsPublished)} published · ${formatInteger(d.productsDraft)} drafts`,
      href: '/products',
    },
  ];

  const kpis = { data: overview.data, error: overview.error, onRetry: overview.reload };

  return (
    <>
      <PageHeader
        display
        title={
          <>
            Welcome back, <span className="text-section whitespace-nowrap">{user.firstName}.</span>
          </>
        }
        description="Your trading overview. All figures include VAT."
        actions={
          <>
            {overview.data?.asOf && (
              <p className="flex h-11 items-center gap-2 rounded-md border border-border bg-surface px-3.5 text-caption font-semibold text-fg">
                <CalendarDays aria-hidden className="size-4" />
                <span className="sr-only">Figures for</span>
                {formatDate(overview.data.asOf)}
              </p>
            )}
            <Button variant="secondary" size="icon" icon={RefreshCw} aria-label="Refresh" onClick={() => setReloadKey((k) => k + 1)} />
          </>
        }
      />

      <KpiGrid label="Business overview" cards={headlineCards} {...kpis} flush className="mb-3 sm:mb-4" />
      {/* One error message is enough: the first row shows it. */}
      {(!overview.error || overview.error instanceof ApiNotAvailableError) && <KpiGrid label="Activity" cards={ACTIVITY_CARDS} compact {...kpis} />}

      <PeriodTotals trading={trading} period={period} />

      <div className="grid grid-cols-1 gap-4 lg:gap-5 xl:grid-cols-3">
        <TradingOverview ref={tradingRef} series={series} onSeries={setSeries} period={period} onPeriod={setPeriod} trading={trading} className="xl:col-span-2" />
        <NeedsAttention queues={queues} />
      </div>

      <TrendingPanels className="mt-4 lg:mt-5" />

      <Panel
        title="Recent orders"
        flush
        className="mt-4 overflow-hidden lg:mt-5"
        actions={
          <Link href="/orders" className="group -my-2 inline-flex min-h-11 items-center gap-1.5 text-caption font-semibold text-link hover:underline">
            View all orders
            <ArrowRight aria-hidden className="size-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none" />
          </Link>
        }
      >
        <DataTable
          bare
          caption="Recent orders"
          columns={ORDER_COLUMNS}
          rows={recent.data?.slice(0, RECENT_ORDERS)}
          rowHref={(o) => `/orders/view?id=${o.id}`}
          error={recent.error}
          onRetry={recent.reload}
          empty={{ title: 'No orders yet' }}
          minWidth="44rem"
        />
      </Panel>
    </>
  );
}

/** The work queues, longest-waiting first, and the way into the approval queue. */
function NeedsAttention({ queues }) {
  const approvals = queues.data?.pendingApprovals;
  return (
    <section aria-labelledby="queues-heading" className="flex min-w-0 flex-col rounded-lg border border-border bg-surface p-4 shadow-card sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 id="queues-heading" className="text-section text-fg">
          Needs attention
        </h2>
        <ClipboardList aria-hidden className="size-5 text-fg" />
      </div>
      {queues.error ? (
        <ErrorState error={queues.error} onRetry={queues.reload} className="mt-4" />
      ) : (
        <>
          <ul className="mt-2 flex flex-1 flex-col divide-y divide-border">
            {QUEUES.map((queue) => (
              <li key={queue.id} className="flex flex-1 flex-col justify-center py-1.5">
                <QueueLink {...queue} count={queues.data && queue.count(queues.data)} />
              </li>
            ))}
          </ul>
          <div className="mt-3">
            <MagneticButton href="/approvals" icon={ArrowRight} fullWidth strength={0.06}>
              Review queue{approvals > 0 && ` (${formatInteger(approvals)})`}
            </MagneticButton>
          </div>
        </>
      )}
    </section>
  );
}

function QueueLink({ href, icon: Icon, tone, label, detail, count, lead }) {
  return (
    <Link href={href} className="group -mx-2 flex items-center gap-3 rounded-md px-2 py-2 transition-colors hover:bg-surface-2/60 active:bg-surface-2">
      <span className={cn('grid size-11 shrink-0 place-items-center rounded-md', TILE_TONES[tone])}>
        <Icon aria-hidden className="size-5" strokeWidth={1.85} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-body font-semibold text-fg">{label}</span>
        <span className="block text-meta text-muted">{detail}</span>
      </span>
      {count === undefined ? (
        <Skeleton className="h-10 w-11" />
      ) : (
        // The first queue is yellow while work is waiting; an empty queue stays quiet.
        <span
          className={cn(
            'grid h-10 min-w-11 place-items-center rounded-md px-2 font-display text-section tabular-nums',
            count === 0 ? 'text-subtle' : lead ? 'bg-primary text-primary-fg' : 'text-fg',
          )}
        >
          <NumberCounter value={count} />
        </span>
      )}
      <ChevronRight aria-hidden className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none" />
    </Link>
  );
}
