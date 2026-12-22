'use client';

import { Check, FileMinus, Landmark, X, Zap } from 'lucide-react';
import { useState } from 'react';

import { ActionDialog, useDialogs } from '@/components/screens/ActionDialog';
import { CUSTOMER_TYPE_LABELS } from '@/components/screens/cells';
import { RecordColumns, RecordHeader, RecordLoader } from '@/components/screens/RecordScreen';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import { KpiGrid } from '@/components/ui/KpiCards';
import { DefinitionList, MetaLine, Panel, Stepper, Timeline } from '@/components/ui/Panel';
import { formatDateTime, formatMoney } from '@/lib/format';
import { REFUND_METHODS, REFUND_REJECT_REASONS, refundsService } from '@/lib/services/refunds';

const STAGES = ['PENDING', 'APPROVED', 'PROCESSING', 'COMPLETED'];
const paid = (r) => (r.status === 'COMPLETED' ? r.amount : '0.00');
const approved = (r) => (['APPROVED', 'PROCESSING', 'COMPLETED'].includes(r.status) ? r.amount : '0.00');

const CARDS = [
  { id: 'order', label: 'Original order', value: (d) => d.orderTotal, format: formatMoney },
  { id: 'requested', label: 'Requested refund', tone: 'accent', value: (d) => d.amount, format: formatMoney },
  { id: 'approved', label: 'Approved refund', value: approved, format: formatMoney },
  { id: 'paid', label: 'Paid refund', tone: 'signature', value: paid, format: formatMoney },
];

/** Refund details and credit note (design 124); payment execution and statuses (design 166). */
export function RefundDetail() {
  return (
    <RecordLoader get={refundsService.get} backHref="/refunds" backLabel="Back to refunds" noun="Refund">
      {(r, resource) => <RefundRecord refund={r} reload={resource.reload} />}
    </RecordLoader>
  );
}

function RefundRecord({ refund: r, reload }) {
  const dialogs = useDialogs();
  const toCard = r.method === 'ORIGINAL_PAYMENT';

  return (
    <>
      <RecordHeader
        backHref="/refunds"
        backLabel="Back to refunds"
        eyebrow={`${r.type === 'FULL' ? 'Full' : 'Partial'} refund · ${CUSTOMER_TYPE_LABELS[r.customer.type]}`}
        title={`Refund ${r.number}`}
        badges={
          <>
            <StatusBadge status={r.status} />
            {r.creditNoteNumber ? <Badge tone="success">Credit note {r.creditNoteNumber}</Badge> : <Badge tone="neutral">No credit note</Badge>}
          </>
        }
        meta={<MetaLine items={[r.customer.company ?? r.customer.name, `Order #${r.orderNumber}`, `Requested ${formatDateTime(r.requestedAt)} by ${r.requestedBy}`]} />}
        actions={
          <>
            <Button variant="secondary" href={`/orders/view?id=${r.orderId}`}>
              View original order
            </Button>
            {r.status === 'PENDING' && (
              <>
                <Button variant="secondary" icon={X} onClick={() => dialogs.open('reject')}>
                  Reject
                </Button>
                <Button icon={Check} onClick={() => dialogs.open('approve')}>
                  Approve refund
                </Button>
              </>
            )}
            {['APPROVED', 'FAILED'].includes(r.status) && (
              <Button icon={toCard ? Zap : Landmark} onClick={() => dialogs.open(toCard && r.status !== 'FAILED' ? 'stripe' : 'bacs')}>
                {toCard && r.status !== 'FAILED' ? `Execute Stripe refund (${formatMoney(r.amount)})` : 'Log UK BACS refund'}
              </Button>
            )}
            {r.status === 'COMPLETED' && !r.creditNoteNumber && r.invoiceNumber && (
              <Button icon={FileMinus} href={`/credit-notes/new?invoiceNumber=${r.invoiceNumber}&refund=${r.number}`}>
                Make credit note
              </Button>
            )}
          </>
        }
      />
      {!['REJECTED', 'FAILED'].includes(r.status) && <Stepper steps={['Requested', 'Approved', 'Processing', 'Paid']} current={STAGES.indexOf(r.status)} label="Refund progress" className="mb-5" />}
      {r.failureReason && <p className="mb-5 rounded-md border border-danger/40 bg-danger-soft p-3 text-body text-fg">{r.failureReason}</p>}
      <KpiGrid label="Refund figures" cards={CARDS} data={r} className="mb-5" />
      <RecordColumns
        main={
          <>
            <Panel title="Refund overview">
              <DefinitionList
                items={[
                  { label: 'Reason', value: r.reason },
                  { label: 'Refund to', value: REFUND_METHODS[r.method] },
                  { label: 'Return', value: r.returnNumber ?? 'No return linked' },
                  { label: 'Invoice', value: r.invoiceNumber ?? '—' },
                  { label: 'Approved by', value: r.approvedBy ? `${r.approvedBy} · ${formatDateTime(r.approvedAt)}` : '—' },
                  { label: 'Provider reference', value: r.providerReference ? <span className="font-mono text-meta">{r.providerReference}</span> : '—' },
                  ...(r.rejectionReason ? [{ label: 'Rejected', value: r.rejectionReason, wide: true }] : []),
                ]}
              />
            </Panel>
            <Panel title="Activity history">
              <Timeline label="Refund activity" items={[...r.history].reverse().map((h) => ({ label: h.label, detail: h.note, meta: `${formatDateTime(h.at)} · ${h.by}` }))} />
            </Panel>
          </>
        }
        side={
          <>
            <Panel title="Customer">
              <DefinitionList
                columns={1}
                items={[
                  { label: 'Name', value: r.customer.company ? `${r.customer.company} · ${r.customer.name}` : r.customer.name },
                  { label: 'Reference', value: r.customer.code },
                  { label: 'Email', value: r.customer.email },
                ]}
              />
            </Panel>
            <Panel title="Inventory">
              <p className="text-caption text-muted">Refunds never restock items. Returned stock is graded on the return{r.returnNumber ? ` (${r.returnNumber})` : ''}.</p>
            </Panel>
          </>
        }
      />

      <ActionDialog
        open={dialogs.is('approve')}
        onClose={dialogs.close}
        title={`Approve ${r.number}`}
        description={`Approves ${formatMoney(r.amount)} to ${REFUND_METHODS[r.method].toLowerCase()}. Money moves only when the refund is executed.`}
        confirmLabel="Approve refund"
        noteLabel="Approval note (optional)"
        onConfirm={async ({ note }) => {
          await refundsService.approve(r.id, note);
          reload();
        }}
        successMessage="Refund approved"
      />
      <ActionDialog
        open={dialogs.is('reject')}
        onClose={dialogs.close}
        title={`Reject ${r.number}`}
        confirmLabel="Reject refund"
        tone="danger"
        reasons={REFUND_REJECT_REASONS}
        noteLabel="Message to customer"
        noteRequired
        onConfirm={async ({ reason, note }) => {
          await refundsService.reject(r.id, reason, note);
          reload();
        }}
        successMessage="Refund rejected"
      />
      <ActionDialog
        open={dialogs.is('stripe')}
        onClose={dialogs.close}
        title="Execute Stripe refund"
        description={`Sends ${formatMoney(r.amount)} back to the customer's card through Stripe. This cannot be undone.`}
        confirmLabel={`Refund ${formatMoney(r.amount)}`}
        onConfirm={async () => {
          await refundsService.execute(r.id);
          reload();
        }}
        successMessage="Stripe refund succeeded"
      />
      <BacsDialog open={dialogs.is('bacs')} onClose={dialogs.close} refund={r} onDone={reload} />
    </>
  );
}

function BacsDialog({ open, onClose, refund: r, onDone }) {
  const [reference, setReference] = useState('');
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title="Log UK BACS refund"
      description={`Record the bank transfer of ${formatMoney(r.amount)} you made from the BBEW account.`}
      confirmLabel="Log refund"
      onConfirm={async () => {
        if (!reference.trim()) throw new Error('Enter the bank reference.');
        await refundsService.execute(r.id, { bacsReference: reference.trim() });
        onDone();
      }}
      successMessage="BACS refund logged"
    >
      <TextField label="Bank reference" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="BACS-…" />
    </ActionDialog>
  );
}
