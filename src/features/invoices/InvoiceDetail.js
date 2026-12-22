'use client';

import { Ban, Eye, FileMinus, Pencil, PoundSterling, Send } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { ActionDialog, useDialogs } from '@/components/screens/ActionDialog';
import { RecordColumns, RecordHeader, RecordLoader } from '@/components/screens/RecordScreen';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { SelectField, TextArea, TextField } from '@/components/ui/Field';
import { KpiGrid } from '@/components/ui/KpiCards';
import { DefinitionList, MetaLine, Panel, Timeline } from '@/components/ui/Panel';
import { errorMessage } from '@/lib/api/errors';
import { formatDate, formatDateTime, formatMoney } from '@/lib/format';
import { invoicesService, VOID_REASONS } from '@/lib/services/invoices';

import { InvoiceDocument } from './InvoiceDocument';
import { INVOICE_LABELS } from './InvoicesView';

const CARDS = [
  { id: 'total', label: 'Invoice total', tone: 'accent', value: (d) => d.totalIncVat, format: formatMoney, caption: () => 'Inc VAT' },
  { id: 'vat', label: 'VAT', value: (d) => d.vatAmount, format: formatMoney, caption: () => 'UK standard rate 20%' },
  { id: 'paid', label: 'Paid', value: (d) => d.amountPaid, format: formatMoney },
  { id: 'balance', label: 'Balance due', tone: 'signature', value: (d) => d.balance, format: formatMoney, caption: (d) => `Due ${formatDate(d.dueAt)}` },
];

/** Invoice details and record payment (design 155), PDF preview and send (156), void (174). */
export function InvoiceDetail() {
  return (
    <RecordLoader get={invoicesService.get} backHref="/invoices" backLabel="Back to invoices" noun="Invoice">
      {(i, resource) => <InvoiceRecord invoice={i} reload={resource.reload} />}
    </RecordLoader>
  );
}

function InvoiceRecord({ invoice: i, reload }) {
  const dialogs = useDialogs();
  const payable = ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE', 'UNPAID'].includes(i.status);

  return (
    <>
      <RecordHeader
        backHref="/invoices"
        backLabel="Back to invoices"
        eyebrow="UK VAT invoice"
        title={i.number}
        badges={<StatusBadge status={i.status} label={INVOICE_LABELS[i.status]} />}
        meta={<MetaLine items={[i.customer.company ?? i.customer.name, `Issued ${formatDate(i.issuedAt)}`, `Due ${formatDate(i.dueAt)}`, i.terms]} />}
        actions={
          <>
            <Button variant="secondary" icon={Eye} onClick={() => dialogs.open('preview')}>
              Preview and send
            </Button>
            {i.status === 'DRAFT' && (
              <Button variant="secondary" icon={Pencil} href={`/invoices/edit?id=${i.id}`}>
                Edit draft
              </Button>
            )}
            {!['DRAFT', 'VOID'].includes(i.status) && (
              <Button variant="secondary" icon={FileMinus} href={`/credit-notes/new?invoice=${i.id}`}>
                Credit note
              </Button>
            )}
            {['ISSUED', 'UNPAID', 'DRAFT'].includes(i.status) && i.amountPaid === '0.00' && (
              <Button variant="ghost" icon={Ban} onClick={() => dialogs.open('void')}>
                Void
              </Button>
            )}
            {payable && (
              <Button icon={PoundSterling} onClick={() => dialogs.open('pay')}>
                Record payment
              </Button>
            )}
          </>
        }
      />
      <KpiGrid label="Invoice figures" cards={CARDS} data={i} className="mb-5" />
      <RecordColumns
        main={<InvoiceDocument invoice={i} />}
        side={
          <>
            <Panel title="Links">
              <DefinitionList
                columns={1}
                items={[
                  { label: 'Order', value: i.orderId ? <Link className="underline" href={`/orders/view?id=${i.orderId}`}>#{i.orderNumber}</Link> : 'Manual invoice' },
                  { label: 'Customer', value: `${i.customer.company ?? i.customer.name} (${i.customer.code})` },
                  { label: 'Sent', value: i.sentAt ? `${formatDateTime(i.sentAt)} to ${i.sentTo}` : 'Not sent' },
                  ...(i.voidReason ? [{ label: 'Void reason', value: i.voidReason }] : []),
                ]}
              />
            </Panel>
            <Panel title="Payments">
              {(i.payments ?? []).length === 0 && i.amountPaid === '0.00' ? (
                <p className="text-caption text-muted">No payments recorded.</p>
              ) : (
                <Timeline
                  label="Payments"
                  items={(i.payments?.length ? i.payments : [{ amount: i.amountPaid, method: 'Checkout payment', paidOn: i.issuedAt }]).map((p) => ({
                    label: formatMoney(p.amount),
                    detail: [p.method, p.reference].filter(Boolean).join(' · '),
                    meta: formatDate(p.paidOn),
                  }))}
                />
              )}
            </Panel>
          </>
        }
      />

      <PreviewDialog open={dialogs.is('preview')} onClose={dialogs.close} invoice={i} onSent={reload} />
      <PaymentDialog key={`pay-${i.balance}`} open={dialogs.is('pay')} onClose={dialogs.close} invoice={i} onDone={reload} />
      <ActionDialog
        open={dialogs.is('void')}
        onClose={dialogs.close}
        title={`Void ${i.number}`}
        description="Voiding an issued VAT invoice leaves a permanent audit entry. If payment was received, issue a credit note instead."
        confirmLabel="Confirm void"
        tone="danger"
        reasons={VOID_REASONS}
        noteLabel="Note (optional)"
        onConfirm={async ({ reason, note }) => {
          await invoicesService.void(i.id, reason, note);
          reload();
        }}
        successMessage="Invoice voided"
      />
    </>
  );
}

function PreviewDialog({ open, onClose, invoice: i, onSent }) {
  const { toast } = useToast();
  const [to, setTo] = useState(i.sentTo ?? i.customer.email ?? '');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="drawer-lg"
      title={`Invoice preview · ${i.number}`}
      footer={
        <>
          <Button variant="secondary" onClick={() => window.print()}>
            Print or save PDF
          </Button>
          {i.status !== 'DRAFT' && i.status !== 'VOID' && (
            <Button
              icon={Send}
              loading={busy}
              disabled={!/^\S+@\S+\.\S+$/.test(to)}
              onClick={async () => {
                setBusy(true);
                setError(null);
                try {
                  await invoicesService.send(i.id, { to, message });
                  toast({ title: 'Invoice sent', description: to, tone: 'success' });
                  onSent();
                  onClose();
                } catch (e) {
                  setError(errorMessage(e));
                } finally {
                  setBusy(false);
                }
              }}
            >
              Send invoice
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {i.status !== 'DRAFT' && i.status !== 'VOID' && (
          <div className="grid gap-3">
            <TextField label="Send to" type="email" value={to} onChange={(e) => setTo(e.target.value)} />
            <TextArea label="Message (optional)" rows={2} value={message} onChange={(e) => setMessage(e.target.value)} />
            {error && (
              <p role="alert" className="text-body text-danger">
                {error}
              </p>
            )}
          </div>
        )}
        <InvoiceDocument invoice={i} />
      </div>
    </Dialog>
  );
}

function PaymentDialog({ open, onClose, invoice: i, onDone }) {
  const [amount, setAmount] = useState(i.balance);
  const [method, setMethod] = useState('BACS');
  const [reference, setReference] = useState('');
  const [paidOn, setPaidOn] = useState('');
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title={`Record payment · ${i.number}`}
      description={`Balance due ${formatMoney(i.balance)}. A part payment leaves the invoice part paid.`}
      confirmLabel="Record payment"
      onConfirm={async () => {
        if (!/^\d+(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) throw new Error('Enter an amount in pounds, e.g. 120.00.');
        if (Number(amount) > Number(i.balance)) throw new Error(`The amount is more than the balance (${formatMoney(i.balance)}).`);
        await invoicesService.recordPayment(i.id, { amount: Number(amount).toFixed(2), method, reference, paidOn: paidOn ? new Date(paidOn).toISOString() : null });
        onDone();
      }}
      successMessage="Payment recorded"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Amount (£)" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} />
        <SelectField
          label="Method"
          value={method}
          onChange={(e) => setMethod(e.target.value)}
          options={[
            { value: 'BACS', label: 'UK BACS transfer' },
            { value: 'CARD', label: 'Card (Stripe)' },
            { value: 'CHEQUE', label: 'Cheque' },
            { value: 'ACCOUNT_CREDIT', label: 'Account credit' },
          ]}
        />
        <TextField label="Bank or provider reference" value={reference} onChange={(e) => setReference(e.target.value)} />
        <TextField label="Paid on" type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} hint="Blank: today" />
      </div>
    </ActionDialog>
  );
}
