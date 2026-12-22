'use client';

import { BadgeCheck, Check, Undo2, X } from 'lucide-react';

import { ActionDialog, useDialogs } from '@/components/screens/ActionDialog';
import { RecordColumns, RecordHeader, RecordLoader } from '@/components/screens/RecordScreen';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { DataTable } from '@/components/ui/DataTable';
import { KpiGrid } from '@/components/ui/KpiCards';
import { DefinitionList, MetaLine, Panel, Timeline } from '@/components/ui/Panel';
import { formatDate, formatDateTime, formatMoney, humanize } from '@/lib/format';
import { revenueEntriesService, VAT_RATES } from '@/lib/services/revenueEntries';

import { ENTRY_LABELS, TYPE_LABELS } from './RevenueEntriesView';

const CARDS = [
  { id: 'net', label: 'Net revenue', tone: 'accent', value: (d) => d.net, format: formatMoney },
  { id: 'vat', label: 'VAT', value: (d) => d.vat, format: formatMoney },
  { id: 'gross', label: 'Gross total', value: (d) => d.gross, format: formatMoney },
  { id: 'received', label: 'Verified received', tone: 'signature', value: (d) => d.received, format: formatMoney },
];

/** Revenue entry details, design 135. */
export function RevenueEntryDetail() {
  return (
    <RecordLoader get={revenueEntriesService.get} backHref="/revenue-entries" backLabel="Back to revenue entries" noun="Revenue entry">
      {(e, resource) => <EntryRecord entry={e} reload={resource.reload} />}
    </RecordLoader>
  );
}

function EntryRecord({ entry: e, reload }) {
  const dialogs = useDialogs();
  return (
    <>
      <RecordHeader
        backHref="/revenue-entries"
        backLabel="Back to revenue entries"
        eyebrow={`${humanize(e.type)} · ${TYPE_LABELS[e.customerType]}`}
        title={`${e.reference} · ${e.customer.company ?? e.customer.name}`}
        badges={
          <>
            <StatusBadge status={e.status} label={`Entry: ${ENTRY_LABELS[e.status]}`} />
            <StatusBadge status={e.verification} label={`Payment: ${humanize(e.verification)}`} />
          </>
        }
        meta={<MetaLine items={[`Recognised ${formatDate(e.recognitionDate)}`, `${e.source.code} ${e.source.label}`, `Created by ${e.createdBy}`]} />}
        actions={
          <>
            {e.status === 'POSTED' && e.verification !== 'VERIFIED' && (
              <Button variant="secondary" icon={BadgeCheck} onClick={() => dialogs.open('verify')}>
                Verify payment
              </Button>
            )}
            {e.status === 'POSTED' && e.type !== 'REVERSAL' && (
              <Button variant="secondary" icon={Undo2} onClick={() => dialogs.open('reverse')}>
                Reverse entry
              </Button>
            )}
            {e.status === 'PENDING_APPROVAL' && (
              <>
                <Button variant="secondary" icon={X} onClick={() => dialogs.open('reject')}>
                  Reject
                </Button>
                <Button icon={Check} onClick={() => dialogs.open('approve')}>
                  Approve and post
                </Button>
              </>
            )}
          </>
        }
      />
      <KpiGrid label="Entry figures" cards={CARDS} data={e} className="mb-5" />
      <RecordColumns
        main={
          <>
            <Panel title="Revenue breakdown" flush>
              <DataTable
                columns={[
                  { key: 'd', header: 'Description', primary: true, cell: (l) => l.description },
                  { key: 'rate', header: 'VAT rate', mobile: 'subtitle', cell: (l) => VAT_RATES.find((r) => r.value === l.vatRate)?.label },
                  { key: 'net', header: 'Net', align: 'right', cell: (l) => formatMoney(l.net) },
                  { key: 'vat', header: 'VAT', align: 'right', cell: (l) => formatMoney(l.vat) },
                  { key: 'gross', header: 'Gross', align: 'right', mobile: 'end', cell: (l) => formatMoney(l.gross) },
                ]}
                rows={e.lines}
                rowKey={(l) => `${l.description}-${l.net}`}
                caption="Lines"
                minWidth="36rem"
              />
            </Panel>
            <Panel title="Activity history">
              <Timeline label="Entry history" items={[...e.history].reverse().map((h) => ({ label: h.label, detail: h.note, meta: [formatDateTime(h.at), h.by].filter(Boolean).join(' · ') }))} />
            </Panel>
          </>
        }
        side={
          <>
            <Panel title="Payment">
              <DefinitionList
                columns={1}
                items={[
                  { label: 'Method', value: humanize(e.paymentMethod) },
                  { label: 'Reference', value: e.paymentReference ? <span className="font-mono text-meta">{e.paymentReference}</span> : '—' },
                  { label: 'Outstanding', value: formatMoney(e.outstanding) },
                  { label: 'Documents', value: e.documents.length ? e.documents.join(', ') : 'None attached' },
                ]}
              />
            </Panel>
            <Panel title="Governance">
              <p className="text-caption text-muted">{e.status === 'POSTED' ? 'Posted entries are locked. Use a reversal to correct them.' : e.status === 'DRAFT' ? 'Drafts can be edited until submitted.' : 'Approved by a second person before posting.'}</p>
              {e.approvedBy && <p className="mt-2 text-body text-fg">Approved by {e.approvedBy}</p>}
              {e.notes && <p className="mt-2 text-body text-fg">{e.notes}</p>}
            </Panel>
          </>
        }
      />

      <ActionDialog open={dialogs.is('approve')} onClose={dialogs.close} title={`Approve ${e.reference}`} description={`Posts ${formatMoney(e.net)} net revenue.`} confirmLabel="Approve and post" noteLabel="Note (optional)" onConfirm={async ({ note }) => { await revenueEntriesService.approve(e.id, note); reload(); }} successMessage="Entry posted" />
      <ActionDialog open={dialogs.is('reject')} onClose={dialogs.close} title={`Reject ${e.reference}`} confirmLabel="Reject entry" tone="danger" reasons={['Duplicate of an online order', 'Wrong VAT rate', 'No supporting document', 'Wrong customer', 'Other']} noteLabel="Note" onConfirm={async ({ reason, note }) => { await revenueEntriesService.reject(e.id, reason, note); reload(); }} successMessage="Entry rejected" />
      <ActionDialog open={dialogs.is('verify')} onClose={dialogs.close} title="Verify payment" description={`Confirm ${formatMoney(e.gross)} was received (${e.paymentReference ?? 'no reference'}).`} confirmLabel="Mark verified" noteLabel="Note (optional)" onConfirm={async ({ note }) => { await revenueEntriesService.verify(e.id, note); reload(); }} successMessage="Payment verified" />
      <ActionDialog open={dialogs.is('reverse')} onClose={dialogs.close} title={`Reverse ${e.reference}`} description="Posts a matching negative entry. The original stays in the history." confirmLabel="Post reversal" tone="danger" noteLabel="Reason" noteRequired onConfirm={async ({ note }) => { await revenueEntriesService.reverse(e.id, note); reload(); }} successMessage="Reversal posted" />
    </>
  );
}
