'use client';

import { Ban, Download, Mail, Printer } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { ActionDialog, useDialogs } from '@/components/screens/ActionDialog';
import { DocumentSheet } from '@/components/screens/DocumentSheet';
import { RecordColumns, RecordHeader, RecordLoader } from '@/components/screens/RecordScreen';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import { DefinitionList, MetaLine, Panel } from '@/components/ui/Panel';
import { errorMessage } from '@/lib/api/errors';
import { useAuth } from '@/lib/auth/AuthProvider';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { saveBlob } from '@/lib/download';
import { formatDate, formatDateTime, formatMoney } from '@/lib/format';
import { CREDIT_NOTE_FEATURES, creditNotesService, SETTLEMENT_LABELS } from '@/lib/services/creditNotes';

/** Credit note details and PDF preview, design 169. */
export function CreditNoteDetail() {
  return (
    <RecordLoader get={creditNotesService.get} backHref="/credit-notes" backLabel="Back to credit notes" noun="Credit note">
      {(c, resource) => <CreditNoteRecord note={c} reload={resource.reload} />}
    </RecordLoader>
  );
}

/** Live notes come from refunds and never change: read, download the PDF, send again. */
const manual = CREDIT_NOTE_FEATURES.manual;

function CreditNoteRecord({ note: c, reload }) {
  const dialogs = useDialogs();
  const { toast } = useToast();
  const { can } = useAuth();
  const [downloading, setDownloading] = useState(false);

  const download = async () => {
    setDownloading(true);
    try {
      saveBlob(await creditNotesService.pdf(c.id), `${c.number}.pdf`);
    } catch (error) {
      toast({ title: 'Could not download the PDF', description: errorMessage(error), tone: 'danger' });
    } finally {
      setDownloading(false);
    }
  };
  return (
    <>
      <RecordHeader
        backHref="/credit-notes"
        backLabel="Back to credit notes"
        eyebrow={`Official UK VAT credit note · linked to ${c.invoiceNumber}`}
        title={c.number}
        badges={<StatusBadge status={c.status} />}
        meta={<MetaLine items={[c.customer.company ?? c.customer.name, c.issuedAt ? `Issued ${formatDate(c.issuedAt)}` : 'Not issued', c.createdBy && `Created by ${c.createdBy}`]} />}
        actions={
          <>
            {manual ? (
              <Button variant="secondary" icon={Printer} onClick={() => window.print()}>
                Print or save PDF
              </Button>
            ) : (
              <Button variant="secondary" icon={Download} loading={downloading} onClick={download}>
                Download PDF
              </Button>
            )}
            {c.status !== 'VOID' && (
              <>
                {manual && c.status === 'ISSUED' && (
                  <Button variant="ghost" icon={Ban} onClick={() => dialogs.open('void')}>
                    Void
                  </Button>
                )}
                {can(PERMISSIONS.INVOICES_EDIT) && (
                  <Button icon={Mail} onClick={() => dialogs.open('email')}>
                    {manual ? 'Email credit note' : 'Email again'}
                  </Button>
                )}
              </>
            )}
          </>
        }
      />
      <RecordColumns
        main={
          <DocumentSheet
            kind="VAT credit note"
            seller={c.seller}
            number={c.number}
            party={{ heading: 'Credit to', lines: c.partyLines ?? [c.customer.company ?? c.customer.name, c.customer.company ? c.customer.name : null, c.customer.email] }}
            meta={[
              { label: 'Date', value: c.issuedAt ? formatDate(c.issuedAt) : 'Draft' },
              { label: 'Original invoice', value: c.invoiceNumber },
              { label: 'Reason', value: c.reason },
            ]}
            lines={c.lines.map((l) => ({ key: l.lineNumber ?? l.productId, name: l.name, sku: l.sku, imageUrl: l.imageUrl, quantity: l.quantity, unitPriceExVat: l.unitPriceExVat, lineTotalExVat: l.lineTotalExVat }))}
            totals={[
              ...(Number(c.deliveryExVat ?? 0) > 0 ? [{ label: 'Delivery ex VAT (included)', value: formatMoney(c.deliveryExVat) }] : []),
              { label: 'Net credit', value: formatMoney(c.subtotalExVat) },
              ...(c.vatRows ? c.vatRows.map((v) => ({ label: `VAT at ${v.percent}% on ${formatMoney(v.net)}`, value: formatMoney(v.vat) })) : [{ label: 'VAT (20%)', value: formatMoney(c.vatAmount) }]),
              { label: 'Gross credit', value: `−${formatMoney(c.totalIncVat)}`, emphasis: true },
            ]}
            note={manual ? 'This credit note reduces the amount due on the original invoice. Keep it with your VAT records.' : 'Refunded to your original payment. Keep this credit note with your VAT records.'}
          />
        }
        side={
          <Panel title="Details">
            <DefinitionList
              columns={1}
              items={[
                { label: 'Settlement', value: SETTLEMENT_LABELS[c.settlement] },
                { label: 'Order', value: c.orderId ? <Link className="underline" href={`/orders/view?id=${c.orderId}`}>#{c.orderNumber}</Link> : c.orderNumber ? `#${c.orderNumber}` : '—' },
                ...(c.invoiceId ? [{ label: 'Invoice', value: <Link className="underline" href={`/invoices/view?id=${c.invoiceId}`}>{c.invoiceNumber}</Link> }] : []),
                { label: 'Refund', value: c.refundId ? <Link className="underline" href={`/refunds/view?id=${c.refundId}`}>Open refund</Link> : (c.refundNumber ?? '—') },
                { label: 'Emailed', value: c.sentAt ? [formatDateTime(c.sentAt), c.sentTo].filter(Boolean).join(' to ') : 'Not yet' },
                ...(c.voidReason ? [{ label: 'Void reason', value: c.voidReason }] : []),
              ]}
            />
          </Panel>
        }
      />
      {manual ? (
        <EmailDialog open={dialogs.is('email')} onClose={dialogs.close} note={c} onDone={reload} />
      ) : (
        <ActionDialog
          open={dialogs.is('email')}
          onClose={dialogs.close}
          title={`Email ${c.number} again`}
          description="Sends the credit note to the account's owners and the person who placed the order."
          confirmLabel="Send credit note"
          onConfirm={async () => {
            await creditNotesService.send(c.id);
            reload();
          }}
          successMessage="Credit note sent"
        />
      )}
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
