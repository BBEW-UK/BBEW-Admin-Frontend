'use client';

import { Plus } from 'lucide-react';

import { CustomerCell, date, money } from '@/components/screens/cells';
import { ExportButton } from '@/components/screens/ExportDialog';
import { ListScreen } from '@/components/screens/ListScreen';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { MeterList } from '@/components/ui/Charts';
import { Stacked } from '@/components/ui/DataTable';
import { Panel } from '@/components/ui/Panel';
import { Skeleton } from '@/components/ui/States';
import { formatInteger, formatMoney, formatPercent } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { quotationsService } from '@/lib/services/quotations';

/** Status labels. Tabs and badges follow the API (decision 19 Dec 2026). */
export const QUOTATION_LABELS = {
  REQUESTED: 'Requested',
  SENT: 'Sent',
  REVISION_REQUESTED: 'Revision requested',
  ACCEPTED: 'Accepted',
  DECLINED: 'Declined',
  CANCELLED: 'Cancelled',
  CONVERTED: 'Ordered',
  EXPIRED: 'Expired',
};

/** The status badge, with the mock-only draft and approval flags beside it. */
export function QuotationStatus({ quotation: q }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      <StatusBadge status={q.effectiveStatus} label={QUOTATION_LABELS[q.effectiveStatus]} />
      {q.draft && <Badge tone="neutral">Draft saved</Badge>}
      {q.pendingApproval && <Badge tone="warning">Awaiting approval</Badge>}
    </span>
  );
}

const columns = [
  { key: 'number', header: 'Quote', primary: true, cell: (q) => <Stacked main={q.number} detail={q.version ? `Version ${q.version}` : 'Not priced yet'} /> },
  { key: 'customer', header: 'Trade account', mobile: 'subtitle', cell: (q) => <CustomerCell customer={q.customer} /> },
  { key: 'project', header: 'Project', cell: (q) => q.projectName ?? <span className="text-subtle">—</span>, className: 'max-w-48' },
  { key: 'lines', header: 'Lines', align: 'right', cell: (q) => formatInteger(q.lines?.length ?? q.lineCount) },
  { key: 'total', header: 'Total inc VAT', align: 'right', mobile: 'end', cell: (q) => (q.totalIncVat ? money(q.totalIncVat) : <span className="text-subtle">—</span>) },
  { key: 'discount', header: 'Max discount', align: 'right', cell: (q) => (q.maxDiscountPercent ? <Badge tone={q.maxDiscountPercent > 10 ? 'warning' : 'neutral'}>{q.maxDiscountPercent}%</Badge> : '—') },
  { key: 'valid', header: 'Valid until', cell: (q) => (q.validUntil ? date(q.validUntil) : '—') },
  { key: 'owner', header: 'Prepared by', cell: (q) => q.owner ?? '—' },
  { key: 'status', header: 'Status', mobile: 'end', cell: (q) => <QuotationStatus quotation={q} /> },
];

const exportGroups = [
  { id: 'ref', label: 'Quote and dates', required: true, columns: [{ label: 'Quote', value: (q) => q.number }, { label: 'Version', value: (q) => q.version }, { label: 'Created', value: (q) => q.createdAt }, { label: 'Valid until', value: (q) => q.validUntil }] },
  { id: 'customer', label: 'Customer', columns: [{ label: 'Customer', value: (q) => q.customer.name }, { label: 'Company', value: (q) => q.customer.company }, { label: 'Type', value: (q) => q.customer.type }] },
  { id: 'money', label: 'Subtotal, VAT and total', columns: [{ label: 'Subtotal ex VAT', value: (q) => q.subtotalExVat }, { label: 'Discount ex VAT', value: (q) => q.discountExVat }, { label: 'VAT', value: (q) => q.vatAmount }, { label: 'Total inc VAT', value: (q) => q.totalIncVat }] },
  { id: 'status', label: 'Status and owner', columns: [{ label: 'Status', value: (q) => q.effectiveStatus }, { label: 'Prepared by', value: (q) => q.owner }, { label: 'Order', value: (q) => q.convertedOrderNumber }] },
];

const CARDS = [
  { id: 'total', label: 'Total quotes', tone: 'accent', value: (d) => d.total, caption: () => 'Trade account quotes', href: '/quotations' },
  { id: 'requested', label: 'Requested', value: (d) => d.requested, caption: () => 'Waiting for prices', href: '/quotations?tab=REQUESTED' },
  { id: 'drafts', label: 'Drafts saved', value: (d) => d.drafts, caption: () => 'Priced, not sent yet' },
  { id: 'pending', label: 'Awaiting approval', value: (d) => d.pendingApproval, caption: () => 'Discount above 10%' },
  { id: 'sent', label: 'Sent', value: (d) => d.sent, caption: () => 'With the customer', href: '/quotations?tab=SENT' },
  { id: 'revision', label: 'Revision requested', value: (d) => d.revision_requested, caption: () => 'Customer asked for changes', href: '/quotations?tab=REVISION_REQUESTED' },
  { id: 'accepted', label: 'Accepted', value: (d) => d.accepted, caption: () => 'Customer can place the order', href: '/quotations?tab=ACCEPTED' },
  { id: 'converted', label: 'Ordered', value: (d) => d.converted, href: '/quotations?tab=CLOSED' },
  { id: 'declined', label: 'Declined or cancelled', value: (d) => d.declined + d.cancelled, href: '/quotations?tab=CLOSED' },
  { id: 'expired', label: 'Expired', value: (d) => d.expired, href: '/quotations?tab=CLOSED' },
  { id: 'value', label: 'Total quoted value', tone: 'signature', value: (d) => d.totalValue, format: formatMoney, caption: () => 'Inc VAT · current versions' },
  { id: 'average', label: 'Average quote value', value: (d) => d.averageValue, format: formatMoney },
  { id: 'expiring', label: 'Expiring soon (7 days)', value: (d) => d.expiringSoon, caption: () => 'Sent quotes', href: '/quotations?tab=SENT' },
];

/** Quotation management, designs 94, 95, 97–99 and 101 (closed). */
export function QuotationsView() {
  return (
    <ListScreen
      id="quotations"
      eyebrow="Trade quote workspace"
      title="Quotation management"
      description="Trade account quote requests, priced versions, revisions and messages. Each version is kept; catalogue and account prices are never changed by a quote."
      actions={
        <>
          <ExportButton noun="quotes" fileName="bbew-quotes.csv" load={() => quotationsService.list()} groups={exportGroups} />
          <Button icon={Plus} href="/quotations/new">
            Start a quote
          </Button>
        </>
      }
      kpis={{ label: 'Quotation summary', cards: CARDS, load: quotationsService.summary, initialCount: 4 }}
      insights={<QuotationInsights />}
      tabs={[
        { value: 'REQUESTED', label: 'Requested' },
        { value: 'SENT', label: 'Sent' },
        { value: 'REVISION_REQUESTED', label: 'Revision requested' },
        { value: 'ACCEPTED', label: 'Accepted' },
        { value: 'CLOSED', label: 'Closed' },
      ]}
      tabLabel="Quote status"
      load={({ tab, q }) => quotationsService.list({ tab, q })}
      counts={({ q }) => quotationsService.counts({ q })}
      searchPlaceholder="Search quote number, Trade account, product or SKU…"
      columns={columns}
      rowHref={(q) => (q.status === 'REQUESTED' && !q.pendingApproval ? `/quotations/edit?id=${q.id}` : `/quotations/view?id=${q.id}`)}
      caption="Quotes"
    />
  );
}

function QuotationInsights() {
  const summary = useResource(() => quotationsService.summary(), []);
  const s = summary.data;
  return (
    <div className="mb-5 grid gap-4 lg:mb-6 lg:grid-cols-2">
      <Panel title="Quote response funnel">
        {s ? (
          <MeterList
            label="Quote funnel"
            max={s.funnel.requests}
            items={[
              { label: 'Requests received', value: s.funnel.requests, caption: '100%' },
              { label: 'Priced and sent', value: s.funnel.sent, caption: formatPercent(s.funnel.sent, s.funnel.requests) },
              { label: 'Accepted by the customer', value: s.funnel.accepted, caption: `${formatPercent(s.funnel.accepted, s.funnel.sent)} of sent` },
              { label: 'Ordered', value: s.funnel.converted, caption: `${formatPercent(s.funnel.converted, s.funnel.accepted)} of accepted` },
            ]}
          />
        ) : (
          <Skeleton className="h-40" />
        )}
      </Panel>
      <Panel title="Where quotes are now" description="Current status of every quote">
        {s ? (
          <MeterList
            label="Quotes by status"
            max={s.total}
            items={[
              { label: 'Waiting for BBEW', value: s.requested + s.revision_requested, caption: formatPercent(s.requested + s.revision_requested, s.total) },
              { label: 'Waiting for the customer', value: s.sent + s.accepted, caption: formatPercent(s.sent + s.accepted, s.total) },
              { label: 'Closed', value: s.converted + s.declined + s.cancelled + s.expired, caption: formatPercent(s.converted + s.declined + s.cancelled + s.expired, s.total) },
            ]}
          />
        ) : (
          <Skeleton className="h-28" />
        )}
      </Panel>
    </div>
  );
}
