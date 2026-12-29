'use client';

import { Plus, UserPlus } from 'lucide-react';
import { useLayoutEffect, useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { CustomerTypeBadge } from '@/components/screens/cells';
import { ExportButton } from '@/components/screens/ExportDialog';
import { ListScreen } from '@/components/screens/ListScreen';
import { Button } from '@/components/ui/Button';
import { Stacked } from '@/components/ui/DataTable';
import { formatDateTime } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { PRIORITIES, supportService } from '@/lib/services/support';

import { PRIORITY_LABELS, PriorityBadge, SlaCell, SupportNav, TICKET_LABELS, TicketStatus } from './shared';
import { AssignDialog } from './TicketDialogs';

/** The queue screens of designs 180–190, as tabs of one list. */
const TABS = [
  { value: 'NEW', label: 'New requests' },
  { value: 'UNASSIGNED', label: 'Unassigned' },
  { value: 'MINE', label: 'My tickets' },
  { value: 'IN_PROGRESS', label: 'In progress' },
  { value: 'AWAITING_CUSTOMER', label: 'Awaiting customer' },
  { value: 'AWAITING_INTERNAL', label: 'Awaiting internal' },
  { value: 'ESCALATED', label: 'Escalated' },
  { value: 'OVERDUE', label: 'Overdue' },
  { value: 'RESOLVED', label: 'Resolved' },
  { value: 'CLOSED', label: 'Closed' },
  { value: 'REOPENED', label: 'Reopened' },
  { value: 'TECHNICAL', label: 'Technical and specs' },
];

const exportGroups = [
  { id: 'ticket', label: 'Ticket', required: true, columns: ['Ticket', 'Subject', 'Status', 'Priority', 'Created'].map((k) => ({ label: k, value: (r) => r[k] })) },
  { id: 'customer', label: 'Customer', columns: ['Customer', 'Customer type'].map((k) => ({ label: k, value: (r) => r[k] })) },
  { id: 'handling', label: 'Handling', columns: ['Category', 'Resolve By', 'SLA state'].map((k) => ({ label: k, value: (r) => r[k] })) },
];

/** All support tickets (design 175) and the queue screens (180–190). */
export function TicketsView() {
  const { toast } = useToast();
  const [reloadKey, setReloadKey] = useState(0);
  const [assigning, setAssigning] = useState(null);
  useLayoutEffect(() => () => setAssigning(null), []);
  const cats = useResource(() => supportService.activeCategories(), []);
  return (
    <>
      <SupportNav />
      <ListScreen
        back={{ href: '/support', label: 'Back to support dashboard' }}
        id="tickets"
        eyebrow="Support"
        title="Support tickets"
        description="Every customer request from email, phone, web form and the trade portal. Accept or assign new requests; nothing is discarded silently."
        actions={
          <>
            <ExportButton noun="tickets" fileName="support-tickets" load={supportService.exportRows} groups={exportGroups} />
            <Button icon={Plus} href="/support/tickets/new">
              Create ticket
            </Button>
          </>
        }
        tabs={TABS}
        tabLabel="Queue"
        load={supportService.list}
        counts={supportService.counts}
        searchPlaceholder="Search ticket, customer, email, order, SKU, invoice or quotation…"
        filters={[
          { key: 'status', label: 'Status', options: [{ value: 'ALL', label: 'All statuses' }, ...Object.entries(TICKET_LABELS).map(([value, label]) => ({ value, label }))] },
          { key: 'priority', label: 'Priority', options: [{ value: 'ALL', label: 'All priorities' }, ...PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABELS[p] }))] },
          { key: 'categoryId', label: 'Category', options: [{ value: 'ALL', label: 'All categories' }, ...(cats.data ?? []).map((c) => ({ value: c.id, label: c.name }))] },
        ]}
        columns={[
          { key: 'number', header: 'Ticket', primary: true, cell: (t) => <Stacked main={t.number} detail={t.subject} /> },
          {
            key: 'customer',
            header: 'Customer',
            mobile: 'subtitle',
            cell: (t) => (
              <div className="flex flex-col items-start gap-1">
                <span className="text-body">{t.customer.company ?? t.customer.name}</span>
                <CustomerTypeBadge type={t.customer.type} />
              </div>
            ),
          },
          { key: 'category', header: 'Category', cell: (t) => t.category.name },
          { key: 'priority', header: 'Priority', cell: (t) => <PriorityBadge priority={t.priority} /> },
          { key: 'agent', header: 'Resolve By', cell: (t) => t.agent ?? <span className="text-muted">Unassigned</span> },
          { key: 'status', header: 'Status', mobile: 'end', cell: (t) => <TicketStatus status={t.status} /> },
          { key: 'sla', header: 'SLA', cell: (t) => <SlaCell sla={t.sla} /> },
          { key: 'created', header: 'Created', cell: (t) => formatDateTime(t.createdAt) },
        ]}
        rowHref={(t) => `/support/tickets/view?id=${t.id}`}
        caption="Support tickets"
        empty={{ title: 'No tickets here', description: 'Your support queue is clear, or nothing matches the search and filters.' }}
        reloadKey={reloadKey}
        bulkActions={(rows, clear) => {
          const eligible = rows.filter((t) => !['RESOLVED', 'CLOSED'].includes(t.status));
          return (
            <Button size="sm" icon={UserPlus} disabled={!eligible.length} onClick={() => setAssigning({ rows: eligible, clear })}>
              Assign {eligible.length} tickets
            </Button>
          );
        }}
      />
      <AssignDialog
        open={Boolean(assigning)}
        onClose={() => setAssigning(null)}
        count={assigning?.rows.length}
        onAssign={async (agent) => {
          const results = await Promise.allSettled(assigning.rows.map((t) => supportService.assign(t.id, agent)));
          const failed = results.filter((r) => r.status === 'rejected').length;
          toast({ title: `${results.length - failed} tickets assigned to ${agent}`, tone: failed ? 'warning' : 'success' });
          assigning.clear();
          setReloadKey((k) => k + 1);
        }}
      />
    </>
  );
}
