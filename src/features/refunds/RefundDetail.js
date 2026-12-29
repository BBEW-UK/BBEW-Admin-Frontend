'use client';

import { Check, FileMinus, Landmark, RefreshCw, RotateCcw, X, Zap } from 'lucide-react';
import { useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { ActionDialog, useDialogs } from '@/components/screens/ActionDialog';
import { CUSTOMER_TYPE_LABELS } from '@/components/screens/cells';
import { RecordColumns, RecordHeader, RecordLoader } from '@/components/screens/RecordScreen';
import { ProductCell } from '@/components/screens/ProductCell';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import { KpiGrid } from '@/components/ui/KpiCards';
import { DefinitionList, MetaLine, Panel, Stepper, Timeline } from '@/components/ui/Panel';
import { errorMessage } from '@/lib/api/errors';
import { useAuth } from '@/lib/auth/AuthProvider';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { formatDateTime, formatInteger, formatMoney } from '@/lib/format';
import { REFUND_FEATURES, REFUND_METHODS, REFUND_REJECT_REASONS, refundsService } from '@/lib/services/refunds';

import { refundKind } from './RefundsView';

const APPROVAL_STAGES = ['AWAITING', 'APPROVED', 'PROCESSING'];
const paid = (r) => (r.status === 'SUCCEEDED' ? r.amount : '0.00');
const approved = (r) => (r.status === 'SUCCEEDED' || ['APPROVED', 'PROCESSING'].includes(r.approval) ? r.amount : '0.00');

/** Progress: the mock has the designs' approval step, the API goes straight to the provider. */
function progressOf(r) {
  if (['REJECTED', 'FAILED'].includes(r.status)) return null;
  const done = r.status === 'SUCCEEDED';
  if (REFUND_FEATURES.approval) return { steps: ['Requested', 'Approved', 'Processing', 'Paid'], current: done ? 4 : Math.max(0, APPROVAL_STAGES.indexOf(r.approval)) };
  return { steps: ['Requested', 'With the provider', 'Paid'], current: done ? 3 : 1 };
}

const paidCard = { id: 'paid', label: 'Paid refund', value: paid, format: formatMoney };
const requestedCard = { id: 'requested', label: 'Requested refund', value: (d) => d.amount, format: formatMoney };
const CARDS = REFUND_FEATURES.approval
  ? [{ id: 'order', label: 'Original order', value: (d) => d.orderTotal, format: formatMoney }, requestedCard, { id: 'approved', label: 'Approved refund', value: approved, format: formatMoney }, paidCard]
  : [requestedCard, { id: 'net', label: 'Net ex VAT', value: (d) => d.netAmount, format: formatMoney }, { id: 'vat', label: 'VAT', value: (d) => d.vatAmount, format: formatMoney }, paidCard];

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
  const { toast } = useToast();
  const { can } = useAuth();
  const [syncing, setSyncing] = useState(false);
  const toCard = r.method === 'ORIGINAL_PAYMENT';
  const progress = progressOf(r);
  const mayRefund = can(PERMISSIONS.REFUNDS_CREATE);

  const sync = async () => {
    setSyncing(true);
    try {
      const next = await refundsService.sync(r.id);
      toast({ title: 'Refund checked', description: `The provider reports ${next.status.toLowerCase()}.`, tone: next.status === 'FAILED' ? 'danger' : 'success' });
      reload();
    } catch (error) {
      toast({ title: 'Could not check the refund', description: errorMessage(error), tone: 'danger' });
    } finally {
      setSyncing(false);
    }
  };

  return (
    <>
      <RecordHeader
        backHref="/refunds"
        backLabel="Back to refunds"
        eyebrow={[`Refund · ${refundKind(r)}`, CUSTOMER_TYPE_LABELS[r.customer?.type]].filter(Boolean).join(' · ')}
        title={`Refund ${r.number}`}
        badges={
          <>
            <StatusBadge status={r.status} />
            {r.creditNoteNumber ? <Badge tone="success">Credit note {r.creditNoteNumber}</Badge> : <Badge tone="neutral">No credit note</Badge>}
          </>
        }
        meta={<MetaLine items={[r.customer && (r.customer.company ?? r.customer.name), `Order #${r.orderNumber}`, `Requested ${formatDateTime(r.requestedAt)} by ${r.requestedBy}`]} />}
        actions={
          <>
            <Button variant="secondary" href={`/orders/view?id=${r.orderId}`}>
              View original order
            </Button>
            {!REFUND_FEATURES.approval && r.status === 'PENDING' && can(PERMISSIONS.PAYMENTS_EDIT) && (
              <Button icon={RefreshCw} loading={syncing} onClick={sync}>
                Check with the provider
              </Button>
            )}
            {!REFUND_FEATURES.approval && r.status === 'FAILED' && r.kind === 'ORDER' && mayRefund && (
              <Button icon={RotateCcw} href={`/refunds/new?order=${r.orderId}`}>
                Try again
              </Button>
            )}
            {r.approval === 'AWAITING' && (
              <>
                <Button variant="secondary" icon={X} onClick={() => dialogs.open('reject')}>
                  Reject
                </Button>
                <Button icon={Check} onClick={() => dialogs.open('approve')}>
                  Approve refund
                </Button>
              </>
            )}
            {REFUND_FEATURES.approval && (r.approval === 'APPROVED' || r.status === 'FAILED') && (
              <Button icon={toCard ? Zap : Landmark} onClick={() => dialogs.open(toCard && r.status !== 'FAILED' ? 'stripe' : 'bacs')}>
                {toCard && r.status !== 'FAILED' ? `Execute Stripe refund (${formatMoney(r.amount)})` : 'Log UK BACS refund'}
              </Button>
            )}
            {r.creditNoteId && (
              <Button icon={FileMinus} href={`/credit-notes/view?id=${r.creditNoteId}`}>
                Open credit note
              </Button>
            )}
            {REFUND_FEATURES.approval && r.status === 'SUCCEEDED' && !r.creditNoteNumber && r.invoiceNumber && (
              <Button icon={FileMinus} href={`/credit-notes/new?invoiceNumber=${r.invoiceNumber}&refund=${r.number}`}>
                Make credit note
              </Button>
            )}
          </>
        }
      />
      {progress && <Stepper steps={progress.steps} current={progress.current} label="Refund progress" className="mb-5" />}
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
                  ...(REFUND_FEATURES.approval ? [{ label: 'Return', value: r.returnNumber ?? 'No return linked' }] : []),
                  { label: 'Invoice', value: r.invoiceNumber ?? '—' },
                  { label: 'Approved by', value: REFUND_FEATURES.approval ? (r.approvedBy ? `${r.approvedBy} · ${formatDateTime(r.approvedAt)}` : '—') : 'Not available yet' },
                  { label: 'Provider reference', value: r.providerReference ? <span className="font-mono text-meta">{r.providerReference}</span> : '—' },
                  ...(r.rejectionReason ? [{ label: 'Rejected', value: r.rejectionReason, wide: true }] : []),
                ]}
              />
            </Panel>
            {(r.items?.length > 0 || Number(r.deliveryNet ?? 0) > 0) && <RefundedItems refund={r} />}
            <Panel title="Activity history">
              <Timeline label="Refund activity" items={[...r.history].reverse().map((h) => ({ label: h.label, detail: h.note, meta: `${formatDateTime(h.at)} · ${h.by}` }))} />
            </Panel>
          </>
        }
        side={
          <>
            <Panel title="Customer">
              {r.customer ? (
                <DefinitionList
                  columns={1}
                  items={[
                    { label: 'Name', value: r.customer.company ? `${r.customer.company} · ${r.customer.name}` : r.customer.name },
                    r.customer.code && { label: 'Reference', value: r.customer.code },
                    r.customer.email && { label: 'Email', value: r.customer.email },
                  ].filter(Boolean)}
                />
              ) : (
                <p className="text-caption text-muted">Open the order to see the customer.</p>
              )}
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

function RefundedItems({ refund: r }) {
  return (
    <Panel title="Refunded items" flush>
      <div className="relative overflow-x-auto">
        <table className="w-full min-w-[32rem] text-body">
          <caption className="sr-only">Refunded items</caption>
          <thead>
            <tr className="border-b border-border text-left text-meta text-muted">
              <th scope="col" className="px-4 py-2.5 font-semibold sm:px-5">Item</th>
              <th scope="col" className="px-3 py-2.5 text-right font-semibold">Qty</th>
              <th scope="col" className="px-3 py-2.5 text-right font-semibold">Net</th>
              <th scope="col" className="px-3 py-2.5 text-right font-semibold">VAT</th>
              <th scope="col" className="px-4 py-2.5 text-right font-semibold sm:px-5">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {(r.items ?? []).map((i) => (
              <tr key={i.lineNumber}>
                <td className="px-4 py-3 sm:px-5">
                  <ProductCell name={i.name} sku={i.sku} src={i.imageUrl} />
                </td>
                <td className="px-3 py-3 text-right tabular-nums">{formatInteger(i.quantity)}</td>
                <td className="px-3 py-3 text-right tabular-nums">{formatMoney(i.net)}</td>
                <td className="px-3 py-3 text-right tabular-nums">{formatMoney(i.vat)}</td>
                <td className="px-4 py-3 text-right tabular-nums sm:px-5">{formatMoney(i.gross)}</td>
              </tr>
            ))}
            {Number(r.deliveryNet ?? 0) > 0 && (
              <tr>
                <td className="px-4 py-3 sm:px-5">Delivery charge</td>
                <td className="px-3 py-3" />
                <td className="px-3 py-3 text-right tabular-nums">{formatMoney(r.deliveryNet)}</td>
                <td className="px-3 py-3 text-right tabular-nums">{formatMoney(r.deliveryVat)}</td>
                <td className="px-4 py-3" />
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Panel>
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
