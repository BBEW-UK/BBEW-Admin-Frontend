'use client';

import { Plus } from 'lucide-react';

import { CustomerCell, date, money } from '@/components/screens/cells';
import { ExportButton } from '@/components/screens/ExportDialog';
import { ListScreen } from '@/components/screens/ListScreen';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Stacked } from '@/components/ui/DataTable';
import { formatInteger, formatMoney } from '@/lib/format';
import { RETURN_STATUSES, returnsService } from '@/lib/services/returns';

export const RETURN_LABELS = { REQUESTED: 'Requested', APPROVED: 'Approved', AWAITING_RETURN: 'In transit back', RECEIVED: 'Received', INSPECTED: 'Inspected', COMPLETED: 'Completed', REJECTED: 'Rejected' };

const columns = [
  { key: 'number', header: 'RMA', primary: true, cell: (r) => <span className="font-mono text-meta">{r.number}</span> },
  { key: 'order', header: 'Order', mobile: 'subtitle', cell: (r) => `#${r.orderNumber}` },
  { key: 'customer', header: 'Customer / Trade', cell: (r) => <CustomerCell customer={r.customer} /> },
  { key: 'reason', header: 'Reason', cell: (r) => <Stacked main={r.reason} detail={`${formatInteger(r.lines.reduce((n, l) => n + l.returnQuantity, 0))} units`} /> },
  { key: 'submitted', header: 'Submitted', cell: (r) => date(r.requestedAt) },
  { key: 'value', header: 'Return value', align: 'right', mobile: 'end', cell: (r) => money(r.valueIncVat) },
  { key: 'status', header: 'Status', mobile: 'end', cell: (r) => <StatusBadge status={r.status} label={RETURN_LABELS[r.status]} /> },
];

const exportGroups = [
  { id: 'ref', label: 'RMA and dates', required: true, columns: [{ label: 'RMA', value: (r) => r.number }, { label: 'Submitted', value: (r) => r.requestedAt }] },
  { id: 'order', label: 'Order and customer', columns: [{ label: 'Order', value: (r) => r.orderNumber }, { label: 'Customer', value: (r) => r.customer.name }, { label: 'Company', value: (r) => r.customer.company }] },
  { id: 'detail', label: 'Reason and value', columns: [{ label: 'Reason', value: (r) => r.reason }, { label: 'Value inc VAT', value: (r) => r.valueIncVat }, { label: 'Status', value: (r) => r.status }] },
];

const CARDS = [
  { id: 'open', label: 'Open returns', tone: 'accent', value: (d) => d.open, caption: () => 'Awaiting courier or inspection', href: '/returns?tab=OPEN' },
  { id: 'inspection', label: 'Pending inspection', value: (d) => d.pendingInspection, caption: () => 'Arrived at Trafford Park', href: '/returns?tab=RECEIVED' },
  { id: 'value', label: 'Return value', value: (d) => d.value, format: formatMoney, caption: () => 'Inc VAT · manual restock only' },
  { id: 'completed', label: 'Completed RMAs', tone: 'signature', value: (d) => d.completed, caption: () => 'Linked to refunds or credit notes', href: '/returns?tab=COMPLETED' },
];

/** All return requests (RMA), design 161. */
export function ReturnsView() {
  return (
    <ListScreen
      id="returns"
      eyebrow="Returns and refunds · RMA ledger"
      title="All return requests"
      description="Return requests from approval to inspection. Returned stock is never added back automatically: staff grade each unit."
      actions={
        <>
          <ExportButton noun="returns" fileName="bbew-returns.csv" load={() => returnsService.list()} groups={exportGroups} />
          <Button icon={Plus} href="/returns/new">
            Create return
          </Button>
        </>
      }
      kpis={{ label: 'Return summary', cards: CARDS, load: returnsService.summary }}
      tabs={[{ value: 'OPEN', label: 'Open' }, ...RETURN_STATUSES.map((s) => ({ value: s, label: RETURN_LABELS[s] }))]}
      tabLabel="Return status"
      load={returnsService.list}
      counts={returnsService.counts}
      searchPlaceholder="Search RMA, order, invoice, customer or SKU…"
      columns={columns}
      rowHref={(r) => `/returns/view?id=${r.id}`}
      caption="Return requests"
    />
  );
}
