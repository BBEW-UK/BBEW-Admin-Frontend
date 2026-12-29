'use client';

import { CalendarDays, FileBarChart } from 'lucide-react';
import { useState } from 'react';

import { PageHeader } from '@/components/layout/PageHeader';
import { CustomerCell, date, money, SampleBadge } from '@/components/screens/cells';
import { ExportButton } from '@/components/screens/ExportDialog';
import { ListScreen } from '@/components/screens/ListScreen';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { SeriesChart, MeterList } from '@/components/ui/Charts';
import { DataTable } from '@/components/ui/DataTable';
import { SelectField, TextField } from '@/components/ui/Field';
import { KpiGrid } from '@/components/ui/KpiCards';
import { Panel } from '@/components/ui/Panel';
import { ErrorState, Skeleton } from '@/components/ui/States';
import { formatInteger, formatMoney, formatMoneyCompact, formatMoneyShort } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { revenueService } from '@/lib/services/revenue';

export const REVENUE_LINKS = [
  { value: '/revenue', label: 'Overview' },
  { value: '/revenue/daily', label: 'Daily' },
  { value: '/revenue/monthly', label: 'Monthly' },
  { value: '/revenue/yearly', label: 'Yearly' },
  { value: '/revenue/customers', label: 'By customer' },
  { value: '/revenue/reports', label: 'Reports' },
];

/** Sub-navigation shared by the revenue screens. */
function RevenueNav({ current }) {
  return (
    <nav aria-label="Revenue reports" className="mb-5 flex gap-1 overflow-x-auto">
      {REVENUE_LINKS.map((l) => (
        <Button key={l.value} href={l.value} size="sm" variant={l.value === current ? 'primary' : 'ghost'} aria-current={l.value === current ? 'page' : undefined}>
          {l.label}
        </Button>
      ))}
    </nav>
  );
}

const periodRows = [
  { key: 'orders', header: 'Orders', align: 'right', cell: (r) => formatInteger(r.orders) },
  { key: 'order', header: 'Order revenue', align: 'right', cell: (r) => money(r.orderRevenue) },
  { key: 'refunds', header: 'Refunds', align: 'right', cell: (r) => money(r.refunds) },
  { key: 'net', header: 'Net revenue', align: 'right', mobile: 'end', cell: (r) => money(r.netRevenue) },
  { key: 'vat', header: 'VAT', align: 'right', cell: (r) => money(r.vat) },
  { key: 'profit', header: 'Gross profit', align: 'right', cell: (r) => money(r.grossProfit) },
];

const OVERVIEW_CARDS = [
  { id: 'gross', label: 'Gross sales ex VAT', value: (d) => d.grossSales, format: formatMoney, caption: () => 'Before refunds' },
  { id: 'net', label: 'Net revenue ex VAT', value: (d) => d.netRevenue, format: formatMoney, caption: () => 'After refunds' },
  { id: 'inc', label: 'Net value inc VAT', value: (d) => d.netIncVat, format: formatMoney, caption: (d) => `VAT ${formatMoneyShort(d.vat)}` },
  { id: 'profit', label: 'Gross profit', value: (d) => d.grossProfit, format: formatMoney, caption: (d) => (typeof d.marginPercent === 'number' ? `${d.marginPercent}% margin` : 'Ex VAT') },
  { id: 'discounts', label: 'Total discounts', value: (d) => d.discounts, format: formatMoney },
  { id: 'refunds', label: 'Refund adjustments', value: (d) => d.refunds, format: (v) => `−${formatMoneyShort(v)}`, href: '/refunds' },
  { id: 'cogs', label: 'Cost of goods sold', value: (d) => d.cogs, format: formatMoney, caption: () => 'From cost snapshots' },
  { id: 'orders', label: 'Revenue orders', value: (d) => d.orders },
  { id: 'aov', label: 'Average order value', value: (d) => d.averageOrder, format: formatMoney, caption: () => 'Ex VAT' },
];

/** Revenue overview, design 136. */
export function RevenueOverview() {
  const [days, setDays] = useState('30');
  const data = useResource(() => revenueService.overview({ days: Number(days) }), [days]);
  const d = data.data;
  return (
    <>
      <PageHeader
        eyebrow="Revenue management"
        title="Revenue overview"
        description="All figures in GBP, Europe/London. Recognised revenue excludes VAT and unpaid orders."
        actions={
          <>
            <SampleBadge />
            <SelectField
              label="Period"
              hideLabel
              size="sm"
              value={days}
              onChange={(e) => setDays(e.target.value)}
              options={[
                { value: '7', label: 'Last 7 days' },
                { value: '30', label: 'Last 30 days' },
                { value: '90', label: 'Last 90 days' },
                { value: '365', label: 'Last 12 months' },
              ]}
            />
            <Button icon={FileBarChart} href="/revenue/reports">
              Generate report
            </Button>
          </>
        }
      />
      <RevenueNav current="/revenue" />
      <KpiGrid label="Revenue summary" cards={OVERVIEW_CARDS} data={d} error={data.error} onRetry={data.reload} initialCount={4} className="mb-5" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel title="Net revenue per day" description={`Last ${days} days, ex VAT`} className="lg:col-span-2">
          {d ? <SeriesChart type="line" points={d.trend} format={formatMoneyCompact} caption={`Net revenue per day, last ${days} days`} /> : <Skeleton className="h-52" />}
        </Panel>
        <Panel title="By customer type" description="Net revenue">
          {d ? (
            <MeterList
              label="Net revenue by customer type"
              max={Number(d.netRevenue)}
              format={formatMoney}
              items={[
                { label: 'Trade accounts', value: Number(d.trade), display: formatMoneyShort(d.trade) },
                { label: 'Regular customers', value: Number(d.regular), display: formatMoneyShort(d.regular) },
                { label: 'Guests', value: Number(d.guest), display: formatMoneyShort(d.guest) },
              ]}
            />
          ) : (
            <Skeleton className="h-36" />
          )}
        </Panel>
      </div>
      <RevenueBreakdown days={Number(days)} />
    </>
  );
}

const CATEGORY_LEVELS = [
  { value: 'mainCategories', label: 'Main categories' },
  { value: 'categories', label: 'Subcategories' },
];

/** Net revenue by category and by product, for the period chosen above. */
function RevenueBreakdown({ days }) {
  const [level, setLevel] = useState('mainCategories');
  const data = useResource(() => revenueService.breakdown({ days }), [days]);
  if (data.error) return <ErrorState error={data.error} onRetry={data.reload} className="mt-4" />;
  const chart = (rows, label) =>
    rows ? (
      <MeterList label={label} items={rows.map((r) => ({ label: r.name, value: Number(r.netRevenue), display: formatMoneyShort(r.netRevenue) }))} />
    ) : (
      <Skeleton className="h-72" />
    );
  return (
    <div className="mt-4 grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
      <Panel
        title="Revenue by category"
        description="Net revenue ex VAT"
        actions={<SelectField label="Category level" hideLabel size="sm" value={level} onChange={(e) => setLevel(e.target.value)} options={CATEGORY_LEVELS} />}
      >
        {chart(data.data?.[level], 'Net revenue by category')}
      </Panel>
      <Panel title="Revenue by product" description="Best sellers, net revenue ex VAT">
        {chart(data.data?.products, 'Net revenue by product')}
      </Panel>
    </div>
  );
}

/** Daily revenue, design 137. */
export function RevenueDaily() {
  const [day, setDay] = useState('');
  const data = useResource(() => revenueService.daily(day || undefined), [day]);
  const d = data.data;
  return (
    <>
      <PageHeader
        back={{ href: '/revenue', label: 'Back to revenue overview' }}
        eyebrow="Revenue management"
        title={d ? `Daily revenue · ${d.day.date.split('-').reverse().join('/')}` : 'Daily revenue'}
        description="Basis: revenue recognition date, Europe/London."
        actions={
          <>
            <SampleBadge />
            <TextField label="Day" type="date" value={day} onChange={(e) => setDay(e.target.value)} className="w-44" inputClassName="h-9" />
            <ExportButton noun="days" fileName="bbew-daily-revenue.csv" load={async () => (await revenueService.daily(day || undefined)).rows} groups={periodExport} />
          </>
        }
      />
      <RevenueNav current="/revenue/daily" />
      <KpiGrid
        label="Day summary"
        data={d ? { ...d.day, previous: d.previous } : null}
        error={data.error}
        cards={[
          { id: 'net', label: 'Net revenue', value: (x) => x.netRevenue, format: formatMoney, caption: (x) => (x.previous ? `Previous day ${formatMoneyShort(x.previous.netRevenue)}` : '') },
          { id: 'split', label: 'Order revenue', value: (x) => x.orderRevenue, format: formatMoney, caption: (x) => `${x.orders} orders` },
          { id: 'profit', label: 'Gross profit', value: (x) => x.grossProfit, format: formatMoney, caption: (x) => `VAT ${formatMoneyShort(x.vat)}` },
          { id: 'refunds', label: 'Refunds', value: (x) => x.refunds, format: formatMoney },
        ]}
        className="mb-5"
      />
      <Panel title="Hourly revenue distribution" description="00:00 – 23:59 GMT" className="mb-5">
        {d ? <SeriesChart points={d.hourly} format={formatMoneyCompact} caption="Net revenue per hour" /> : <Skeleton className="h-52" />}
      </Panel>
      <Panel title="Date-wise breakdown" description="The selected day and the 13 days before it" flush>
        <DataTable columns={[{ key: 'date', header: 'Date', primary: true, cell: (r) => date(r.date) }, ...periodRows]} rows={d?.rows} rowKey={(r) => r.date} loading={!d} caption="Daily revenue" minWidth="60rem" />
      </Panel>
    </>
  );
}

const periodExport = [
  {
    id: 'all',
    label: 'Revenue figures',
    required: true,
    columns: [
      { label: 'Period', value: (r) => r.date ?? r.month ?? r.year },
      { label: 'Orders', value: (r) => r.orders },
      { label: 'Order revenue', value: (r) => r.orderRevenue },
      { label: 'Refunds', value: (r) => r.refunds },
      { label: 'Net revenue', value: (r) => r.netRevenue },
      { label: 'VAT', value: (r) => r.vat },
      { label: 'Gross profit', value: (r) => r.grossProfit },
    ],
  },
];

function PeriodScreen({ current, title, description, load, periodKey, periodHeader, format }) {
  const data = useResource(load, []);
  const rows = data.data;
  const chart = rows ? [...rows].reverse().map((r) => ({ label: format(r[periodKey]), value: Number(r.netRevenue) })) : null;
  return (
    <>
      <PageHeader back={{ href: '/revenue', label: 'Back to revenue overview' }} eyebrow="Revenue management" title={title} description={description} actions={<><SampleBadge /><ExportButton noun="periods" fileName={`bbew-${periodKey}-revenue.csv`} load={load} groups={periodExport} /></>} />
      <RevenueNav current={current} />
      <Panel title="Net revenue" description="Ex VAT" className="mb-5">
        {chart ? <SeriesChart points={chart} format={formatMoneyCompact} caption={`${title}: net revenue`} /> : <Skeleton className="h-52" />}
      </Panel>
      <Panel title="Breakdown" flush>
        <DataTable columns={[{ key: 'period', header: periodHeader, primary: true, cell: (r) => format(r[periodKey]) }, ...periodRows]} rows={rows} loading={!rows} error={data.error} onRetry={data.reload} caption={title} minWidth="60rem" />
      </Panel>
    </>
  );
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Monthly revenue, design 138. */
export function RevenueMonthly() {
  return <PeriodScreen current="/revenue/monthly" title="Monthly revenue" description="Calendar months, newest first." load={revenueService.monthly} periodKey="month" periodHeader="Month" format={(m) => `${MONTHS[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`} />;
}

/** Yearly revenue, design 139 (UK financial years, April to March). */
export function RevenueYearly() {
  return <PeriodScreen current="/revenue/yearly" title="Yearly revenue" description="UK financial years, April to March. The current year is part-way through." load={revenueService.yearly} periodKey="year" periodHeader="Financial year" format={(y) => y} />;
}

/** Revenue by customer: Regular customers (140) and Trade accounts (141). */
export function RevenueCustomers() {
  return (
    <>
      <ListScreen
        back={{ href: '/revenue', label: 'Back to revenue overview' }}
        id="revenue-customers"
        eyebrow="Revenue management"
        title="Revenue by customer"
        description="Net revenue from eligible orders, less refunds."
        actions={<RevenueNav current="/revenue/customers" />}
        tabs={[
          { value: 'TRADE', label: 'Trade accounts' },
          { value: 'REGULAR', label: 'Regular customers' },
          { value: 'GUEST', label: 'Guests' },
        ]}
        tabLabel="Customer type"
        load={async ({ tab, q }) => {
          const types = tab === 'ALL' ? ['TRADE', 'REGULAR', 'GUEST'] : [tab];
          const rows = (await Promise.all(types.map((t) => revenueService.customers(t)))).flat();
          const needle = q.trim().toLowerCase();
          return rows.filter((r) => !needle || `${r.customer.name} ${r.customer.company ?? ''} ${r.customer.code}`.toLowerCase().includes(needle));
        }}
        searchPlaceholder="Search customer name, company or reference…"
        columns={[
          { key: 'customer', header: 'Customer', primary: true, cell: (r) => <CustomerCell customer={r.customer} /> },
          { key: 'type', header: 'Type', mobile: 'subtitle', cell: (r) => <Badge tone="neutral">{r.customer.type === 'TRADE' ? 'Trade' : r.customer.type === 'GUEST' ? 'Guest' : 'Regular'}</Badge> },
          { key: 'orders', header: 'Eligible orders', align: 'right', cell: (r) => formatInteger(r.orders) },
          { key: 'order', header: 'Order revenue', align: 'right', cell: (r) => money(r.orderRevenue) },
          { key: 'refunds', header: 'Refunds', align: 'right', cell: (r) => money(r.refunds) },
          { key: 'net', header: 'Net revenue', align: 'right', mobile: 'end', cell: (r) => money(r.netRevenue) },
          { key: 'profit', header: 'Gross profit', align: 'right', cell: (r) => money(r.grossProfit) },
        ]}
        rowHref={(r) => (r.customer.type === 'GUEST' ? `/guests/view?id=${r.id}` : `/customers?q=${r.customer.code}`)}
        caption="Revenue by customer"
      />
    </>
  );
}

const SCOPES = [
  { value: 'ALL', label: 'All sources' },
  { value: 'ORDER', label: 'Orders' },
  { value: 'CREDIT_NOTE', label: 'Credit notes' },
  { value: 'TRADE', label: 'Trade accounts' },
  { value: 'REGULAR', label: 'Regular customers' },
];
const KIND_LABELS = { ORDER: 'Order', CREDIT_NOTE: 'Credit note' };

/** Revenue reports and export builder, design 142. Read-only. */
export function RevenueReports() {
  const [scope, setScope] = useState('ALL');
  const [view, setView] = useState('ledger');
  const rows = useResource(() => revenueService.ledger({ scope }), [scope]);
  return (
    <>
      <PageHeader
        back={{ href: '/revenue', label: 'Back to revenue overview' }}
        eyebrow="Revenue management"
        title="Revenue reports and export"
        description="Read-only reporting. Exports are recorded in the activity log."
        actions={<ExportButton noun="ledger rows" fileName="bbew-revenue-ledger.csv" load={() => revenueService.ledger({ scope })} groups={[{ id: 'all', label: 'VAT and net revenue ledger', required: true, columns: [{ label: 'Source', value: (r) => KIND_LABELS[r.kind] }, { label: 'Reference', value: (r) => r.reference }, { label: 'Date', value: (r) => r.date }, { label: 'Customer', value: (r) => r.customer.company ?? r.customer.name }, { label: 'Net', value: (r) => r.net }, { label: 'VAT', value: (r) => r.vat }, { label: 'Gross', value: (r) => r.gross }] }]} label="Export CSV" />}
      />
      <RevenueNav current="/revenue/reports" />
      <Panel title="Report configuration" className="mb-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <SelectField label="Report" value={view} onChange={(e) => setView(e.target.value)} options={[{ value: 'ledger', label: 'UK VAT and net revenue ledger' }]} />
          <SelectField label="Scope" value={scope} onChange={(e) => setScope(e.target.value)} options={SCOPES} />
          <div className="flex items-end">
            <p className="flex items-center gap-2 text-caption text-muted">
              <CalendarDays aria-hidden className="size-4" /> Basis: invoice and recognition date
            </p>
          </div>
        </div>
      </Panel>
      <Panel title="Preview" description="Read-only" flush>
        <DataTable
          columns={[
            { key: 'ref', header: 'Source and reference', primary: true, cell: (r) => <span>{KIND_LABELS[r.kind]} · <span className="font-mono text-meta">{r.reference}</span></span> },
            { key: 'customer', header: 'Customer', mobile: 'subtitle', cell: (r) => <CustomerCell customer={r.customer} /> },
            { key: 'date', header: 'Date', cell: (r) => date(r.date) },
            { key: 'net', header: 'Net', align: 'right', cell: (r) => money(r.net) },
            { key: 'vat', header: 'VAT (20%)', align: 'right', cell: (r) => money(r.vat) },
            { key: 'gross', header: 'Gross', align: 'right', mobile: 'end', cell: (r) => money(r.gross) },
          ]}
          rows={rows.data}
          loading={rows.loading && !rows.data}
          error={rows.error}
          rowHref={(r) => r.href}
          caption="Revenue ledger"
          minWidth="52rem"
        />
      </Panel>
    </>
  );
}
