'use client';

import { ArrowRight, ClipboardCheck, ListChecks, PackageX, RefreshCw } from 'lucide-react';
import { motion } from 'motion/react';
import Link from 'next/link';
import { useState } from 'react';

import { PageHeader } from '@/components/layout/PageHeader';
import { StatusBadge } from '@/components/ui/Badge';
import { ExpandingButton } from '@/components/ui/ExpandingButton';
import { KpiCard, KpiGrid } from '@/components/ui/KpiCards';
import { MagneticButton } from '@/components/ui/MagneticButton';
import { NumberCounter } from '@/components/ui/NumberCounter';
import { SlidePanels } from '@/components/ui/SlidePanels';
import { ErrorState, Skeleton } from '@/components/ui/States';
import { Tabs } from '@/components/ui/Tabs';
import { useAuth } from '@/lib/auth/AuthProvider';
import { formatDateTime, formatInteger, formatMoney, formatMoneyCompact, formatPercent } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { spring } from '@/lib/motion';
import { dashboardService } from '@/lib/services/dashboard';
import { ordersService } from '@/lib/services/orders';

import { OrdersTrendChart } from './OrdersTrendChart';

const PERIODS = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: '7 days' },
  { value: 'month', label: '30 days' },
];

const change = (percent) => `${percent >= 0 ? '+' : ''}${percent}% vs last 30 days`;

/** The eight business-wide figures from Stitch design 16. */
const OVERVIEW_CARDS = [
  {
    id: 'revenue',
    label: 'Total revenue',
    tone: 'accent',
    value: (d) => d.revenueIncVat,
    format: formatMoney,
    caption: (d) => change(d.revenueChangePercent),
    captionTone: 'success',
  },
  {
    id: 'customers',
    label: 'Total customers',
    value: (d) => d.customers,
    caption: (d) => change(d.customersChangePercent),
    captionTone: 'success',
    href: '/customers',
  },
  {
    id: 'trade',
    label: 'Total trade accounts',
    value: (d) => d.tradeAccounts,
    caption: (d) => `${formatInteger(d.pendingTradeApplications)} pending approval`,
    captionTone: 'warning',
    href: '/trade-applications',
  },
  {
    id: 'products',
    label: 'Total products listed',
    value: (d) => d.products,
    badge: (d) => `${formatPercent(d.products, d.productCapacity)} of ${formatInteger(d.productCapacity)} capacity`,
    caption: (d) => `${formatInteger(d.productsPublished)} published · ${formatInteger(d.productsDraft)} drafts`,
    href: '/products',
  },
  {
    id: 'orders',
    label: 'Total orders',
    value: (d) => d.orders,
    caption: (d) => `${formatInteger(d.awaitingDispatch)} awaiting dispatch`,
    href: '/orders',
  },
  {
    id: 'quotations',
    label: 'Total quotations',
    value: (d) => d.quotations,
    badge: (d) => ({ text: `${d.quotationWinRatePercent}% win rate`, tone: 'success' }),
    caption: (d) => `${formatInteger(d.quotationsAwaitingReply)} awaiting reply`,
  },
  {
    id: 'baskets',
    label: 'Active baskets',
    value: (d) => d.activeBaskets,
    badge: (d) => ({ text: `${formatMoney(d.basketValueIncVat)} live value`, tone: 'info' }),
    caption: (d) => `${formatInteger(d.basketsRetail)} regular · ${formatInteger(d.basketsTrade)} trade`,
  },
  {
    id: 'low-stock',
    label: 'Low stock alert',
    tone: 'accent',
    value: (d) => d.lowStock,
    caption: (d) => `${formatInteger(d.outOfStock)} out of stock`,
    captionTone: 'warning',
    href: '/products',
  },
];

/** The trading figures for the chosen period. */
const PERIOD_CARDS = [
  { id: 'orders', label: 'Orders', value: (d) => d.orders, caption: () => 'Placed in the period' },
  { id: 'revenue', label: 'Revenue', value: (d) => d.revenueIncVat, format: formatMoneyCompact, caption: () => 'Inc. VAT' },
  { id: 'average', label: 'Avg. order', value: (d) => d.averageOrderValueIncVat, format: formatMoney, caption: () => 'Inc. VAT' },
  { id: 'new-customers', label: 'New customers', value: (d) => d.newCustomers, caption: () => 'Accounts opened' },
];

export function DashboardView() {
  const { user } = useAuth();
  const [period, setPeriod] = useState('today');
  const periodIndex = PERIODS.findIndex((p) => p.value === period);

  const overview = useResource(() => dashboardService.overview(), []);
  const summary = useResource(() => dashboardService.summary(period), [period]);
  const trend = useResource(() => dashboardService.ordersTrend(), []);
  const queues = useResource(() => dashboardService.queues(), []);
  const recent = useResource(() => ordersService.list({ group: 'ALL' }), []);

  function reloadAll() {
    overview.reload();
    summary.reload();
    trend.reload();
    queues.reload();
    recent.reload();
  }

  return (
    <>
      <PageHeader
        title={`Welcome back, ${user.firstName}`}
        description="Today’s trading at a glance. Figures are inc. VAT."
        actions={<ExpandingButton icon={RefreshCw} label="Refresh" onClick={reloadAll} />}
      />

      <KpiGrid
        label="Business overview"
        cards={OVERVIEW_CARDS}
        data={overview.data}
        error={overview.error}
        onRetry={overview.reload}
      />

      <section aria-labelledby="kpi-heading" className="mb-6">
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
          <h2 id="kpi-heading" className="font-medium text-fg">
            Trading by period
          </h2>
          <Tabs
            tabs={PERIODS}
            value={period}
            onChange={setPeriod}
            ariaLabel="Reporting period"
            idBase="period"
            fullWidth
            className="sm:w-fit"
          />
        </div>

        {summary.error ? (
          <ErrorState error={summary.error} onRetry={summary.reload} />
        ) : (
          <SlidePanels index={periodIndex} panelKey={period} id="period-panel" labelledBy={`period-tab-${period}`}>
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              {PERIOD_CARDS.map((card) => (
                <KpiCard key={card.id} card={card} data={summary.loading ? undefined : summary.data} />
              ))}
            </div>
            {summary.data && <TradeShare percent={summary.data.tradeShare} />}
          </SlidePanels>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-5">
        <section aria-labelledby="trend-heading" className="rounded-lg border border-border bg-surface p-4 shadow-card lg:col-span-3">
          <h2 id="trend-heading" className="font-medium text-fg">
            Orders per day
          </h2>
          <p className="mb-4 text-meta text-muted">Last 14 days</p>
          {trend.error ? (
            <ErrorState error={trend.error} onRetry={trend.reload} />
          ) : trend.data ? (
            <OrdersTrendChart values={trend.data} />
          ) : (
            <Skeleton className="h-48" />
          )}
        </section>

        <section aria-labelledby="queues-heading" className="flex flex-col gap-3 lg:col-span-2">
          <h2 id="queues-heading" className="font-medium text-fg">
            Needs attention
          </h2>
          {queues.error ? (
            <ErrorState error={queues.error} onRetry={queues.reload} />
          ) : (
            <>
              <QueueCard
                href="/approvals"
                icon={ListChecks}
                label="Changes awaiting approval"
                count={queues.data?.pendingApprovals}
              />
              <QueueCard
                href="/trade-applications"
                icon={ClipboardCheck}
                label="Trade applications to review"
                count={queues.data?.pendingTradeApplications}
              />
              <QueueCard
                href="/products"
                icon={PackageX}
                label="Products at or below low stock"
                count={queues.data?.lowStockProducts}
              />
              <div className="mt-1 hidden gap-3 lg:flex">
                <MagneticButton href="/approvals" iconRight={ArrowRight}>
                  Review queue
                </MagneticButton>
                <MagneticButton href="/orders" variant="secondary">
                  All orders
                </MagneticButton>
              </div>
            </>
          )}
        </section>
      </div>

      <section aria-labelledby="recent-heading" className="mt-6">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="recent-heading" className="font-medium text-fg">
            Recent orders
          </h2>
          <Link href="/orders" className="text-body font-medium text-primary-ink hover:underline">
            View all
          </Link>
        </div>
        {recent.error ? (
          <ErrorState error={recent.error} onRetry={recent.reload} />
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface shadow-card">
            {(recent.data?.slice(0, 5) ?? Array.from({ length: 5 }, () => null)).map((order, i) => (
              <li key={order?.id ?? i} className="flex items-center gap-3 px-4 py-3">
                {order ? (
                  <>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-body font-medium text-fg">{order.customer.name}</p>
                      <p className="text-meta text-muted">
                        {order.orderNumber} · {formatDateTime(order.placedAt)}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span className="text-body font-medium tabular-nums">{formatMoney(order.totalIncVat)}</span>
                      <StatusBadge status={order.status} />
                    </div>
                  </>
                ) : (
                  <Skeleton className="h-10 w-full" />
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function TradeShare({ percent }) {
  return (
    <div className="mt-3 rounded-lg border border-border bg-surface p-4 shadow-card">
      <div className="mb-2 flex justify-between text-meta">
        <span className="font-medium text-fg">
          Trade <NumberCounter value={percent} format={(n) => `${Math.round(n)}%`} />
        </span>
        <span className="text-muted">
          Retail <NumberCounter value={100 - percent} format={(n) => `${Math.round(n)}%`} />
        </span>
      </div>
      <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full">
        <motion.div
          className="h-full rounded-l-full bg-primary"
          initial={{ width: 0 }}
          animate={{ width: `${percent}%` }}
          transition={spring.layout}
        />
        <div className="h-full flex-1 rounded-r-full bg-surface-3" />
      </div>
    </div>
  );
}

function QueueCard({ href, icon: Icon, label, count }) {
  return (
    <Link
      href={href}
      className="group flex items-center gap-3 rounded-lg border border-border bg-surface p-4 shadow-card transition-colors hover:border-border-strong active:bg-surface-2"
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-md bg-surface-2 text-fg">
        <Icon aria-hidden className="size-5" />
      </span>
      <span className="flex-1 text-body text-fg">{label}</span>
      {count === undefined ? (
        <Skeleton className="h-7 w-8" />
      ) : (
        <NumberCounter value={count} className="font-numeric text-h3 font-medium tabular-nums text-fg" />
      )}
      <ArrowRight aria-hidden className="size-4 text-muted transition-transform group-hover:translate-x-1" />
    </Link>
  );
}
