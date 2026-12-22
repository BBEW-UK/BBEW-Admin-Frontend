'use client';

import { Ban, Mail, Printer } from 'lucide-react';
import { useState } from 'react';

import { ActionDialog, useDialogs } from '@/components/screens/ActionDialog';
import { DocumentSheet } from '@/components/screens/DocumentSheet';
import { RecordColumns, RecordHeader, RecordLoader } from '@/components/screens/RecordScreen';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import { DefinitionList, MetaLine, Panel } from '@/components/ui/Panel';
import { formatDate, formatDateTime, formatMoney } from '@/lib/format';
import { creditNotesService, SETTLEMENT_LABELS } from '@/lib/services/creditNotes';

/** Credit note details and PDF preview, design 169. */
export function CreditNoteDetail() {
  return (
    <RecordLoader get={creditNotesService.get} backHref="/credit-notes" backLabel="Back to credit notes" noun="Credit note">
      {(c, resource) => <CreditNoteRecord note={c} reload={resource.reload} />}
    </RecordLoader>
  );
}

function CreditNoteRecord({ note: c, reload }) {
  const dialogs = useDialogs();
  return (
    <>
      <RecordHeader
        backHref="/credit-notes"
        backLabel="Back to credit notes"
        eyebrow={`Official UK VAT credit note · linked to ${c.invoiceNumber}`}
        title={c.number}
        badges={<StatusBadge status={c.status} />}
        meta={<MetaLine items={[c.customer.company ?? c.customer.name, c.issuedAt ? `Issued ${formatDate(c.issuedAt)}` : 'Not issued', `Created by ${c.createdBy}`]} />}
        actions={
          <>
            <Button variant="secondary" icon={Printer} onClick={() => window.print()}>
              Print or save PDF
            </Button>
            {c.status !== 'VOID' && (
              <>
                {c.status === 'ISSUED' && (
                  <Button variant="ghost" icon={Ban} onClick={() => dialogs.open('void')}>
                    Void
                  </Button>
                )}
                <Button icon={Mail} onClick={() => dialogs.open('email')}>
                  Email credit note
                </Button>
              </>
            )}
          </>
        }
      />
      <RecordColumns
        main={
          <DocumentSheet
            kind="VAT credit note"
            number={c.number}
            party={{ heading: 'Credit to', lines: [c.customer.company ?? c.customer.name, c.customer.company ? c.customer.name : null, c.customer.email] }}
            meta={[
              { label: 'Date', value: c.issuedAt ? formatDate(c.issuedAt) : 'Draft' },
              { label: 'Original invoice', value: c.invoiceNumber },
              { label: 'Reason', value: c.reason },
            ]}
            lines={c.lines.map((l) => ({ key: l.productId, name: l.name, sku: l.sku, quantity: l.quantity, unitPriceExVat: l.unitPriceExVat, lineTotalExVat: l.lineTotalExVat }))}
            totals={[
              { label: 'Net credit', value: formatMoney(c.subtotalExVat) },
              { label: 'VAT (20%)', value: formatMoney(c.vatAmount) },
              { label: 'Gross credit', value: `−${formatMoney(c.totalIncVat)}`, emphasis: true },
            ]}
            note="This credit note reduces the amount due on the original invoice. Keep it with your VAT records."
          />
        }
        side={
          <Panel title="Details">
            <DefinitionList
              columns={1}
              items={[
                { label: 'Settlement', value: SETTLEMENT_LABELS[c.settlement] },
                { label: 'Order', value: c.orderNumber ? `#${c.orderNumber}` : '—' },
                { label: 'Refund', value: c.refundNumber ?? '—' },
                { label: 'Emailed', value: c.sentAt ? `${formatDateTime(c.sentAt)} to ${c.sentTo}` : 'Not yet' },
                ...(c.voidReason ? [{ label: 'Void reason', value: c.voidReason }] : []),
              ]}
            />
          </Panel>
        }
      />
      <EmailDialog open={dialogs.is('email')} onClose={dialogs.close} note={c} onDone={reload} />
      <ActionDialog
        open={dialogs.is('void')}
        onClose={dialogs.close}
        title={`Void ${c.number}`}
        description="The credit is reversed on the invoice and an audit entry is kept. Issue a new credit note if needed."
        confirmLabel="Void credit note"
        tone="danger"
        noteLabel="Reason"
        noteRequired
        onConfirm={async ({ note }) => {
          await creditNotesService.void(c.id, note);
          reload();
        }}
        successMessage="Credit note voided"
      />
    </>
  );
}

function EmailDialog({ open, onClose, note: c, onDone }) {
  const [to, setTo] = useState(c.customer.email ?? '');
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title="Email credit note"
      confirmLabel="Send"
      onConfirm={async () => {
        if (!/^\S+@\S+\.\S+$/.test(to)) throw new Error('Enter a valid email address.');
        await creditNotesService.send(c.id, to);
        onDone();
      }}
      successMessage="Credit note sent"
    >
      <TextField label="Send to" type="email" value={to} onChange={(e) => setTo(e.target.value)} />
    </ActionDialog>
  );
}
