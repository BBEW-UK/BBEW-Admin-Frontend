'use client';

import { FileMinus, Plus } from 'lucide-react';

import { CustomerCell, CustomerTypeBadge, customerTypeOptions, date, money } from '@/components/screens/cells';
import { ExportButton } from '@/components/screens/ExportDialog';
import { ListScreen } from '@/components/screens/ListScreen';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Stacked } from '@/components/ui/DataTable';
import { useAuth } from '@/lib/auth/AuthProvider';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { formatMoney } from '@/lib/format';
import { REFUND_FEATURES, REFUND_METHODS, refundsService } from '@/lib/services/refunds';

/** The API says what was refunded (order items or a held payment), not whether it was all of it. */
export const refundKind = (r) => (r.kind === 'PAYMENT' ? 'Held payment' : r.type === 'FULL' ? 'Full' : r.type === 'PARTIAL' ? 'Partial' : 'Order items');

const APPROVAL_LABELS = { AWAITING: 'To approve', APPROVED: 'Approved', PROCESSING: 'Processing' };

const columns = [
  { key: 'number', header: 'Refund', primary: true, cell: (r) => <span className="font-mono text-meta">{r.number}</span> },
  { key: 'order', header: REFUND_FEATURES.approval ? 'Order / return' : 'Order / credit note', mobile: 'subtitle', cell: (r) => <Stacked main={`#${r.orderNumber}`} detail={REFUND_FEATURES.approval ? (r.returnNumber ?? 'No return') : (r.creditNoteNumber ?? 'No credit note')} /> },
  { key: 'customer', header: 'Customer', cell: (r) => <CustomerCell customer={r.customer} /> },
  { key: 'type', header: 'Customer type', cell: (r) => <CustomerTypeBadge type={r.customer?.type} /> },
  { key: 'kind', header: 'Refund', cell: (r) => <Badge tone="neutral">{refundKind(r)}</Badge> },
  { key: 'reason', header: 'Reason', cell: (r) => r.reason, className: 'max-w-48' },
  { key: 'method', header: 'Method', cell: (r) => REFUND_METHODS[r.method] },
  { key: 'requested', header: 'Requested', cell: (r) => date(r.requestedAt) },
  { key: 'amount', header: 'Amount', align: 'right', mobile: 'end', cell: (r) => money(r.amount) },
  { key: 'status', header: 'Status', mobile: 'end', cell: (r) => <StatusBadge status={r.status} label={APPROVAL_LABELS[r.approval]} /> },
];

const exportGroups = [
  { id: 'ref', label: 'Refund and dates', required: true, columns: [{ label: 'Refund', value: (r) => r.number }, { label: 'Requested', value: (r) => r.requestedAt }, { label: 'Completed', value: (r) => r.completedAt }] },
  { id: 'links', label: 'Order, invoice and credit note', columns: [{ label: 'Order', value: (r) => r.orderNumber }, { label: 'Invoice', value: (r) => r.invoiceNumber }, { label: 'Return', value: (r) => r.returnNumber }, { label: 'Credit note', value: (r) => r.creditNoteNumber }] },
  { id: 'money', label: 'Amount and method', columns: [{ label: 'Type', value: refundKind }, { label: 'Amount', value: (r) => r.amount }, { label: 'Method', value: (r) => r.method }, { label: 'Status', value: (r) => r.status }] },
];

const CARDS = [
  { id: 'total', label: 'Total refund requests', value: (d) => d.total, caption: () => 'All statuses', href: '/refunds' },
  { id: 'refunded', label: 'Total refunded', value: (d) => d.refunded, format: formatMoney, caption: (d) => (d.period ? `Succeeded, ${d.period}` : 'Succeeded refunds only') },
  { id: 'pending', label: 'Pending refunds', value: (d) => d.pending, caption: () => 'Money not back yet', href: '/refunds?tab=PENDING' },
  { id: 'succeeded', label: 'Succeeded refunds', value: (d) => d.succeeded, caption: () => 'Money sent back', href: '/refunds?tab=SUCCEEDED' },
  { id: 'toApprove', label: 'To approve', value: (d) => d.toApprove, caption: (d) => `Requested: ${formatMoney(d.toApproveValue)}`, href: REFUND_FEATURES.approval ? '/refunds?tab=TO_APPROVE' : undefined },
  { id: 'approved', label: 'Approved refunds', value: (d) => d.approved, caption: (d) => `Awaiting payout: ${formatMoney(d.approvedValue)}` },
  { id: 'rejected', label: 'Rejected', value: (d) => d.rejected, href: REFUND_FEATURES.approval ? '/refunds?tab=REJECTED' : undefined },
  { id: 'failed', label: 'Failed', value: (d) => d.failed, caption: () => 'Gateway refund failed', href: '/refunds?tab=FAILED' },
];

/** Refund management, designs 120–123. */
export function RefundsView() {
  const { can } = useAuth();
  return (
    <ListScreen
      id="refunds"
      eyebrow="Financial operations"
      title="Refund management"
      description="Refunds of paid orders and held payments, with their credit notes. Refunds never restock inventory."
      actions={
        <>
          <Button variant="secondary" icon={FileMinus} href="/credit-notes">
            Credit notes
          </Button>
          <ExportButton noun="refunds" fileName="bbew-refunds.csv" load={() => refundsService.list()} groups={exportGroups} />
          {can(PERMISSIONS.REFUNDS_CREATE) && (
            <Button icon={Plus} href="/refunds/new">
              Create refund
            </Button>
          )}
        </>
      }
      kpis={{ label: 'Refund summary', cards: CARDS, load: refundsService.summary, initialCount: 4 }}
      tabs={[
        { value: 'PENDING', label: 'Pending' },
        { value: 'SUCCEEDED', label: 'Succeeded' },
        { value: 'FAILED', label: 'Failed' },
        ...(REFUND_FEATURES.approval ? [{ value: 'TO_APPROVE', label: 'To approve' }, { value: 'REJECTED', label: 'Rejected' }] : []),
      ]}
      tabLabel="Refund status"
      load={({ tab, q, filters }) => refundsService.list({ tab, q, filters: { 'customer.type': filters.customerType, type: filters.type } })}
      counts={({ q, filters }) => refundsService.counts({ q, filters: { 'customer.type': filters.customerType, type: filters.type } })}
      searchPlaceholder="Search refund, order, invoice, credit note, return or customer…"
      filters={[
        { key: 'customerType', label: 'Customer type', options: customerTypeOptions },
        ...(REFUND_FEATURES.approval ? [{ key: 'type', label: 'Refund type', options: [{ value: 'ALL', label: 'Full and partial' }, { value: 'FULL', label: 'Full' }, { value: 'PARTIAL', label: 'Partial' }] }] : []),
      ]}
      columns={columns}
      rowHref={(r) => `/refunds/view?id=${r.id}`}
      caption="Refunds"
    />
  );
}
