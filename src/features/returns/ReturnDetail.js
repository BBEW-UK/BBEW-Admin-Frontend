'use client';

import { Check, ClipboardCheck, PackageCheck, PoundSterling, X } from 'lucide-react';
import { useState } from 'react';

import { ActionDialog, useDialogs } from '@/components/screens/ActionDialog';
import { RecordColumns, RecordHeader, RecordLoader } from '@/components/screens/RecordScreen';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { DataTable } from '@/components/ui/DataTable';
import { SelectField, TextField } from '@/components/ui/Field';
import { DefinitionList, MetaLine, Panel, Stepper, Timeline } from '@/components/ui/Panel';
import { formatDate, formatDateTime, formatInteger, formatMoney } from '@/lib/format';
import { CARRIERS } from '@/lib/services/orders';
import { RETURN_METHODS, returnsService } from '@/lib/services/returns';

import { RETURN_LABELS } from './ReturnsView';

const STAGES = ['REQUESTED', 'APPROVED', 'AWAITING_RETURN', 'RECEIVED', 'INSPECTED', 'COMPLETED'];

/** Return details, approval and shipping (design 163); receive and inspect (164). */
export function ReturnDetail() {
  return (
    <RecordLoader get={returnsService.get} backHref="/returns" backLabel="Back to returns" noun="Return">
      {(r, resource) => <ReturnRecord rma={r} reload={resource.reload} />}
    </RecordLoader>
  );
}

function ReturnRecord({ rma: r, reload }) {
  const dialogs = useDialogs();
  const units = r.lines.reduce((n, l) => n + l.returnQuantity, 0);

  return (
    <>
      <RecordHeader
        backHref="/returns"
        backLabel="Back to returns"
        eyebrow="Return request"
        title={`Return ${r.number}`}
        badges={<StatusBadge status={r.status} label={RETURN_LABELS[r.status]} />}
        meta={<MetaLine items={[`Order #${r.orderNumber}`, r.customer.company ?? r.customer.name, `Submitted ${formatDate(r.requestedAt)}`]} />}
        actions={
          <>
            {r.status === 'REQUESTED' && (
              <>
                <Button variant="secondary" icon={X} onClick={() => dialogs.open('reject')}>
                  Reject
                </Button>
                <Button icon={Check} onClick={() => dialogs.open('approve')}>
                  Approve return
                </Button>
              </>
            )}
            {['APPROVED', 'AWAITING_RETURN'].includes(r.status) && (
              <Button icon={PackageCheck} onClick={() => dialogs.open('receive')}>
                Mark received
              </Button>
            )}
            {r.status === 'RECEIVED' && (
              <Button icon={ClipboardCheck} onClick={() => dialogs.open('inspect')}>
                Warehouse inspection
              </Button>
            )}
            {r.status === 'INSPECTED' && (
              <>
                <Button variant="secondary" onClick={() => dialogs.open('complete')}>
                  Complete return
                </Button>
                <Button icon={PoundSterling} href={`/refunds/new?order=${r.orderId}&return=${r.number}`}>
                  Proceed to refund
                </Button>
              </>
            )}
          </>
        }
      />
      {r.status !== 'REJECTED' && <Stepper steps={STAGES.map((s) => RETURN_LABELS[s])} current={Math.max(0, STAGES.indexOf(r.status))} label="Return progress" className="mb-5" />}
      <RecordColumns
        main={
          <>
            <Panel title="Returned items" flush>
              <DataTable
                columns={[
                  { key: 'product', header: 'Product', primary: true, cell: (l) => l.name },
                  { key: 'sku', header: 'SKU', mobile: 'subtitle', cell: (l) => <span className="font-mono text-meta">{l.sku}</span> },
                  { key: 'qty', header: 'Return qty', align: 'right', cell: (l) => `${formatInteger(l.returnQuantity)} of ${formatInteger(l.quantity)}` },
                  { key: 'unit', header: 'Unit ex VAT', align: 'right', cell: (l) => formatMoney(l.unitPriceExVat) },
                  { key: 'condition', header: 'Condition', mobile: 'end', cell: (l) => (l.condition ? <StatusBadge status={l.condition} /> : <span className="text-subtle">Not inspected</span>) },
                ]}
                rows={r.lines}
                rowKey={(l) => l.productId}
                caption="Returned items"
                minWidth="40rem"
              />
            </Panel>
            <Panel title="Customer reason">
              <p className="text-body text-fg">{r.reason}</p>
              {r.customerComment && <p className="mt-1 text-caption text-muted">“{r.customerComment}”</p>}
              {r.evidence.length > 0 && <p className="mt-3 text-meta text-muted">Evidence: {r.evidence.join(', ')}</p>}
            </Panel>
            <Panel title="History">
              <Timeline label="Return history" items={[...r.history].reverse().map((h) => ({ label: h.label, detail: h.note, meta: `${formatDateTime(h.at)} · ${h.by}` }))} />
            </Panel>
          </>
        }
        side={
          <>
            <Panel title="Approval and courier">
              <DefinitionList
                columns={1}
                items={[
                  { label: 'Return method', value: RETURN_METHODS[r.returnMethod] },
                  { label: 'Return tracking', value: r.returnTracking ? <span className="font-mono text-meta">{r.returnTracking}</span> : '—' },
                  { label: 'Units', value: formatInteger(units) },
                  { label: 'Return value', value: `${formatMoney(r.valueExVat)} ex VAT · ${formatMoney(r.valueIncVat)} inc VAT` },
                  ...(r.inspection ? [{ label: 'Inspection', value: `${r.inspection.sellable} sellable · ${r.inspection.quarantined} quarantined · ${r.inspection.damaged} damaged` }] : []),
                  ...(r.rejectionReason ? [{ label: 'Rejected', value: r.rejectionReason }] : []),
                ]}
              />
            </Panel>
            <Panel title="Linked records">
              <div className="flex flex-col items-start gap-2">
                <Button variant="secondary" size="sm" href={`/orders/view?id=${r.orderId}`}>
                  Order #{r.orderNumber}
                </Button>
                {r.invoiceNumber && (
                  <Button variant="secondary" size="sm" href={`/invoices?q=${r.invoiceNumber}`}>
                    Invoice {r.invoiceNumber}
                  </Button>
                )}
                <Button variant="secondary" size="sm" href={`/refunds?q=${r.number}`}>
                  Refunds for this return
                </Button>
              </div>
            </Panel>
          </>
        }
      />

      <ApproveDialog open={dialogs.is('approve')} onClose={dialogs.close} rma={r} onDone={reload} />
      <ActionDialog
        open={dialogs.is('reject')}
        onClose={dialogs.close}
        title={`Reject ${r.number}`}
        description="The customer is emailed the reason."
        confirmLabel="Reject return"
        tone="danger"
        reasons={['Outside the 30-day return window', 'Item used or installed', 'Not bought from BBEW', 'Non-returnable item (cut cable)', 'Other']}
        noteLabel="Message to customer"
        noteRequired
        onConfirm={async ({ reason, note }) => {
          await returnsService.reject(r.id, reason, note);
          reload();
        }}
        successMessage="Return rejected"
      />
      <ActionDialog
        open={dialogs.is('receive')}
        onClose={dialogs.close}
        title="Mark parcel received"
        description="Records that the return arrived at Trafford Park. Nothing is restocked until inspection."
        confirmLabel="Mark received"
        onConfirm={async () => {
          await returnsService.markReceived(r.id);
          reload();
        }}
        successMessage="Return received"
      />
      <InspectDialog key={`inspect-${r.id}`} open={dialogs.is('inspect')} onClose={dialogs.close} rma={r} units={units} onDone={reload} />
      <ActionDialog
        open={dialogs.is('complete')}
        onClose={dialogs.close}
        title="Complete return"
        description="Closes the RMA. Refunds and credit notes stay linked."
        confirmLabel="Complete return"
        onConfirm={async () => {
          await returnsService.complete(r.id);
          reload();
        }}
        successMessage="Return completed"
      />
    </>
  );
}

function ApproveDialog({ open, onClose, rma: r, onDone }) {
  const [method, setMethod] = useState(r.returnMethod);
  const [carrier, setCarrier] = useState(CARRIERS[0]);
  const [tracking, setTracking] = useState('');
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title={`Approve ${r.number}`}
      description="The customer is emailed return instructions. Add a courier waybill now or later."
      confirmLabel="Approve return"
      noteLabel="Note (optional)"
      onConfirm={async ({ note }) => {
        await returnsService.approve(r.id, { method, tracking: tracking ? `${carrier} ${tracking}` : null, note });
        onDone();
      }}
      successMessage="Return approved"
    >
      <SelectField label="Return method" value={method} onChange={(e) => setMethod(e.target.value)} options={Object.entries(RETURN_METHODS).map(([value, label]) => ({ value, label }))} />
      {method === 'COURIER_COLLECTION' && (
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="Carrier" value={carrier} onChange={(e) => setCarrier(e.target.value)} options={CARRIERS.map((c) => ({ value: c, label: c }))} />
          <TextField label="Return waybill (optional)" value={tracking} onChange={(e) => setTracking(e.target.value)} />
        </div>
      )}
    </ActionDialog>
  );
}

/** Grade each unit (design 164). Only confirmed sellable units go back into stock. */
function InspectDialog({ open, onClose, rma: r, units, onDone }) {
  const [grades, setGrades] = useState({ sellable: String(units), quarantined: '0', damaged: '0' });
  const [confirmed, setConfirmed] = useState(false);
  const total = Object.values(grades).reduce((n, v) => n + (Number(v) || 0), 0);
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      size="drawer"
      title={`Receive and inspect · ${r.number}`}
      description="Returned items are never added back to sellable stock automatically. Grade every unit."
      confirmLabel="Confirm inspection"
      noteLabel="Inspection note (optional)"
      onConfirm={async ({ note }) => {
        if (total !== units) throw new Error(`Grade all ${units} units (currently ${total}).`);
        if (!confirmed) throw new Error('Confirm the physical inspection first.');
        await returnsService.inspect(r.id, { sellable: Number(grades.sellable), quarantined: Number(grades.quarantined), damaged: Number(grades.damaged), note });
        onDone();
      }}
      successMessage="Inspection recorded"
    >
      {['sellable', 'quarantined', 'damaged'].map((k) => (
        <TextField
          key={k}
          label={{ sellable: 'Return to sellable stock', quarantined: 'Quarantined (QA hold)', damaged: 'Damaged / write-off' }[k]}
          type="number"
          min={0}
          max={units}
          value={grades[k]}
          onChange={(e) => setGrades((g) => ({ ...g, [k]: e.target.value }))}
        />
      ))}
      <p className="text-caption text-muted">
        {total} of {units} units graded.
      </p>
      <Checkbox
        checked={confirmed}
        onChange={(e) => setConfirmed(e.target.checked)}
        label={`I confirm the physical inspection is complete and authorise moving ${Number(grades.sellable) || 0} sellable units into stock.`}
      />
    </ActionDialog>
  );
}
