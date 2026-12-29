'use client';

import { useId } from 'react';

import { SeriesChart } from '@/components/ui/Charts';
import { KpiGrid } from '@/components/ui/KpiCards';
import { SplitBar } from '@/components/ui/SplitBar';
import { ErrorState, Skeleton } from '@/components/ui/States';
import { Tabs } from '@/components/ui/Tabs';
import { cn } from '@/lib/cn';
import { formatDayMonth, formatInteger, formatMoney, formatMoneyCompact, formatTime } from '@/lib/format';

const PERIODS = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: '7 days' },
  { value: 'month', label: '30 days' },
];

const count = (n, one) => `${formatInteger(n)} ${n === 1 ? one : `${one}s`}`;

/** What can be charted. `value` only positions a point; `display` is the figure people read. */
const SERIES = [
  { id: 'revenue', label: 'Revenue', type: 'line', axisFormat: formatMoneyCompact, value: (p) => Number(p.revenueIncVat), display: (p) => formatMoney(p.revenueIncVat) },
  { id: 'customers', label: 'Customers', type: 'column', value: (p) => p.customers, display: (p) => count(p.customers, 'customer') },
  { id: 'orders', label: 'Orders', type: 'column', value: (p) => p.orders, display: (p) => count(p.orders, 'order') },
];

const PERIOD_TEXT = { today: 'today', week: 'in the last 7 days', month: 'in the last 30 days' };

/**
 * The period's totals and how its revenue splits between Trade and Retail, shown after the
 * dashboard's KPI rows. The period is the one chosen on the chart.
 */
export function PeriodTotals({ trading, period }) {
  const data = trading.loading ? undefined : trading.data;
  // The chart below shows the error and its retry button.
  if (trading.error) return null;
  const cards = [
    { id: 'orders', label: 'Orders', value: (d) => d.orders, caption: () => `Placed ${PERIOD_TEXT[period]}` },
    { id: 'revenue', label: 'Revenue', value: (d) => d.revenueIncVat, format: formatMoney, caption: () => 'Inc. VAT' },
    { id: 'average', label: 'Avg. order', value: (d) => d.averageOrderValueIncVat, format: formatMoney, caption: () => 'Inc. VAT', unavailable: 'No orders' },
    { id: 'new-customers', label: 'New customers', value: (d) => d.newCustomers, caption: () => 'Accounts opened' },
  ];
  return (
    <div className="mb-5 flex flex-col gap-3 sm:gap-4 lg:mb-6">
      <KpiGrid label={`Totals ${PERIOD_TEXT[period]}`} cards={cards} data={data} flush />
      {/* Hidden when the API has no split, rather than loading for ever. */}
      {(data === undefined || typeof data?.tradePercent === 'number') && (
        <div className="rounded-lg border border-border bg-surface p-4 shadow-card sm:p-5">
          {data ? (
            <SplitBar label="Revenue by customer type" left={{ label: 'Trade', percent: data.tradePercent }} right={{ label: 'Retail', percent: data.retailPercent }} />
          ) : (
            <Skeleton className="h-11" />
          )}
        </div>
      )}
    </div>
  );
}

const CHART_HEIGHT = 'h-48 sm:h-56';

/**
 * Revenue, customers or orders over a period (client admin review, ADR 0016). The Total revenue and Total customers cards choose the series too, so
 * the dashboard holds it, and the period's data (`trading`), which PeriodTotals shows too.
 *
 * @param {{ series: 'revenue' | 'customers' | 'orders', onSeries: (id: string) => void,
 *   period: 'today' | 'week' | 'month', onPeriod: (value: string) => void, trading: object,
 *   ref?: React.Ref<HTMLElement>, className?: string }} props
 */
export function TradingOverview({ series: seriesId, onSeries, period, onPeriod, trading, ref, className }) {
  const chartId = useId();
  const series = SERIES.find((s) => s.id === seriesId);
  const data = trading.data;
  const periodLabel = PERIODS.find((p) => p.value === period).label;
  const formatLabel = data?.unit === 'hour' ? formatTime : formatDayMonth;

  return (
    <section ref={ref} aria-labelledby="trading-heading" className={cn('flex min-w-0 scroll-mt-32 flex-col rounded-lg border border-border bg-surface p-4 shadow-card sm:p-5', className)}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 id="trading-heading" className="text-section text-fg">
          Trading overview
        </h2>
        <Tabs tabs={PERIODS} value={period} onChange={onPeriod} ariaLabel="Reporting period" idBase="period" fullWidth className="sm:w-fit" />
      </div>

      <div role="tabpanel" id="period-panel" aria-labelledby={`period-tab-${period}`} aria-busy={trading.loading} className="flex flex-1 flex-col">
        {trading.error ? (
          <ErrorState error={trading.error} onRetry={trading.reload} className="mt-4" />
        ) : (
          <>
            <div role="group" aria-label="Figure to chart" className="mt-1 flex flex-wrap gap-x-4 sm:gap-x-7">
              {SERIES.map((s) => {
                const selected = s.id === seriesId;
                return (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={selected}
                    aria-controls={chartId}
                    onClick={() => onSeries(s.id)}
                    className={cn('flex min-h-11 items-center gap-2 rounded-sm text-caption transition-colors', selected ? 'font-semibold text-fg' : 'text-muted hover:text-fg')}
                  >
                    <span aria-hidden className={cn('size-2.5 rounded-full transition-colors', selected ? 'bg-chart-1' : 'bg-border-strong')} />
                    {s.label}
                  </button>
                );
              })}
            </div>

            <div id={chartId} className="mt-1 flex flex-1 flex-col justify-center">
              {data && !trading.loading ? (
                // Keyed, so the chart draws in again and drops its pinned point when it changes.
                <SeriesChart
                  key={`${series.id}-${period}`}
                  type={series.type}
                  points={data.points.map((p) => ({ label: formatLabel(p.at), value: series.value(p), display: series.display(p) }))}
                  axisFormat={series.axisFormat}
                  caption={`${series.label}, ${periodLabel.toLowerCase()}`}
                  height={CHART_HEIGHT}
                />
              ) : (
                <Skeleton className={cn('mt-3 mb-7', CHART_HEIGHT)} />
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
