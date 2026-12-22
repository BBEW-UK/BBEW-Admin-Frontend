'use client';

import { FileMinus, Plus } from 'lucide-react';

import { CustomerCell, CustomerTypeBadge, customerTypeOptions, date, money } from '@/components/screens/cells';
import { ExportButton } from '@/components/screens/ExportDialog';
import { ListScreen } from '@/components/screens/ListScreen';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Stacked } from '@/components/ui/DataTable';
import { formatMoney } from '@/lib/format';
import { REFUND_METHODS, refundsService } from '@/lib/services/refunds';

const columns = [
  { key: 'number', header: 'Refund', primary: true, cell: (r) => <span className="font-mono text-meta">{r.number}</span> },
  { key: 'order', header: 'Order / return', mobile: 'subtitle', cell: (r) => <Stacked main={`#${r.orderNumber}`} detail={r.returnNumber ?? 'No return'} /> },
  { key: 'customer', header: 'Customer', cell: (r) => <CustomerCell customer={r.customer} /> },
  { key: 'type', header: 'Customer type', cell: (r) => <CustomerTypeBadge type={r.customer.type} /> },
  { key: 'kind', header: 'Refund', cell: (r) => <Badge tone="neutral">{r.type === 'FULL' ? 'Full' : 'Partial'}</Badge> },
  { key: 'reason', header: 'Reason', cell: (r) => r.reason, className: 'max-w-48' },
  { key: 'method', header: 'Method', cell: (r) => REFUND_METHODS[r.method] },
  { key: 'requested', header: 'Requested', cell: (r) => date(r.requestedAt) },
  { key: 'amount', header: 'Amount', align: 'right', mobile: 'end', cell: (r) => money(r.amount) },
  { key: 'status', header: 'Status', mobile: 'end', cell: (r) => <StatusBadge status={r.status} /> },
];

const exportGroups = [
  { id: 'ref', label: 'Refund and dates', required: true, columns: [{ label: 'Refund', value: (r) => r.number }, { label: 'Requested', value: (r) => r.requestedAt }, { label: 'Completed', value: (r) => r.completedAt }] },
  { id: 'links', label: 'Order, invoice and credit note', columns: [{ label: 'Order', value: (r) => r.orderNumber }, { label: 'Invoice', value: (r) => r.invoiceNumber }, { label: 'Return', value: (r) => r.returnNumber }, { label: 'Credit note', value: (r) => r.creditNoteNumber }] },
  { id: 'money', label: 'Amount and method', columns: [{ label: 'Type', value: (r) => r.type }, { label: 'Amount', value: (r) => r.amount }, { label: 'Method', value: (r) => r.method }, { label: 'Status', value: (r) => r.status }] },
];

const CARDS = [
  { id: 'total', label: 'Total refund requests', tone: 'accent', value: (d) => d.total, caption: () => 'All statuses', href: '/refunds' },
  { id: 'refunded', label: 'Total refunded', tone: 'signature', value: (d) => d.refunded, format: formatMoney, caption: () => 'Settled refunds only' },
  { id: 'pending', label: 'Pending refunds', value: (d) => d.pending, caption: (d) => `Requested: ${formatMoney(d.pendingValue)}`, href: '/refunds?tab=PENDING' },
  { id: 'approved', label: 'Approved refunds', value: (d) => d.approved, caption: (d) => `Awaiting payout: ${formatMoney(d.approvedValue)}`, href: '/refunds?tab=APPROVED' },
  { id: 'processing', label: 'Processing refunds', value: (d) => d.processing, caption: (d) => `In gateway queue: ${formatMoney(d.processingValue)}`, href: '/refunds?tab=PROCESSING' },
  { id: 'completed', label: 'Completed refunds', value: (d) => d.completed, caption: (d) => `${d.completedFull} full + ${d.completed - d.completedFull} partial`, href: '/refunds?tab=COMPLETED' },
  { id: 'rejected', label: 'Rejected', value: (d) => d.rejected, href: '/refunds?tab=REJECTED' },
  { id: 'failed', label: 'Failed', value: (d) => d.failed, caption: () => 'Gateway refund failed', href: '/refunds?tab=FAILED' },
];

/** Refund management, designs 120–123. */
export function RefundsView() {
  return (
    <ListScreen
      id="refunds"
      eyebrow="Financial operations"
      title="Refund management"
      description="Refund requests, return checks, approvals, payouts and credit notes for UK GBP orders. Refunds never restock inventory."
      actions={
        <>
          <Button variant="secondary" icon={FileMinus} href="/credit-notes">
            Credit notes
          </Button>
          <ExportButton noun="refunds" fileName="bbew-refunds.csv" load={() => refundsService.list()} groups={exportGroups} />
          <Button icon={Plus} href="/refunds/new">
            Create refund
          </Button>
        </>
      }
      kpis={{ label: 'Refund summary', cards: CARDS, load: refundsService.summary, initialCount: 4 }}
      tabs={[
        { value: 'PENDING', label: 'Pending' },
        { value: 'APPROVED', label: 'Approved' },
        { value: 'PROCESSING', label: 'Processing' },
        { value: 'COMPLETED', label: 'Completed' },
        { value: 'REJECTED', label: 'Rejected' },
        { value: 'FAILED', label: 'Failed' },
      ]}
      tabLabel="Refund status"
      load={({ tab, q, filters }) => refundsService.list({ tab, q, filters: { 'customer.type': filters.customerType, type: filters.type } })}
      counts={({ q, filters }) => refundsService.counts({ q, filters: { 'customer.type': filters.customerType, type: filters.type } })}
      searchPlaceholder="Search refund, order, invoice, credit note, return or customer…"
      filters={[
        { key: 'customerType', label: 'Customer type', options: customerTypeOptions },
        { key: 'type', label: 'Refund type', options: [{ value: 'ALL', label: 'Full and partial' }, { value: 'FULL', label: 'Full' }, { value: 'PARTIAL', label: 'Partial' }] },
      ]}
      columns={columns}
      rowHref={(r) => `/refunds/view?id=${r.id}`}
      caption="Refunds"
    />
  );
}
