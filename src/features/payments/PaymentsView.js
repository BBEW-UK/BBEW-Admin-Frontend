'use client';

import { BadgeCheck, ExternalLink, FileText, Flag, Receipt, RefreshCw } from 'lucide-react';
import { useLayoutEffect, useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { ActionDialog, useDialogs } from '@/components/screens/ActionDialog';
import { CustomerCell, CustomerTypeBadge, customerTypeOptions, dateTime, money, mono, statusOptions } from '@/components/screens/cells';
import { ExportButton } from '@/components/screens/ExportDialog';
import { ListScreen } from '@/components/screens/ListScreen';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Stacked } from '@/components/ui/DataTable';
import { Dialog } from '@/components/ui/Dialog';
import { DefinitionList } from '@/components/ui/Panel';
import { formatDateTime, formatInteger, formatMoney } from '@/lib/format';
import { PAYMENT_METHOD_LABELS, paymentsService, VERIFICATION_STATUSES } from '@/lib/services/payments';

const VERIFICATION_LABELS = { VERIFIED: 'Verified', UNVERIFIED: 'Awaiting bank match', NEEDS_REVIEW: 'Needs review' };

const columns = [
  { key: 'ref', header: 'Transaction ref', primary: true, cell: (p) => <span className="font-mono text-meta">{p.reference}</span> },
  { key: 'order', header: 'Order / invoice', mobile: 'subtitle', cell: (p) => <Stacked main={`#${p.orderNumber}`} detail={p.invoiceNumber ?? 'No invoice'} /> },
  { key: 'customer', header: 'Customer', cell: (p) => <CustomerCell customer={p.customer} /> },
  { key: 'type', header: 'Type', cell: (p) => <CustomerTypeBadge type={p.customer.type} /> },
  { key: 'method', header: 'Method', cell: (p) => <Stacked main={PAYMENT_METHOD_LABELS[p.method] ?? p.method} detail={p.cardLast4 ? `•••• ${p.cardLast4}` : p.provider} /> },
  { key: 'date', header: 'Date', cell: (p) => dateTime(p.createdAt) },
  { key: 'amount', header: 'Amount', align: 'right', mobile: 'end', cell: (p) => money(p.amount) },
  { key: 'status', header: 'Payment', mobile: 'end', cell: (p) => <StatusBadge status={p.status} /> },
  { key: 'verification', header: 'Verification', cell: (p) => <StatusBadge status={p.verification} label={VERIFICATION_LABELS[p.verification]} /> },
];

const exportGroups = [
  { id: 'ref', label: 'Reference and date', required: true, columns: [{ label: 'Reference', value: (p) => p.reference }, { label: 'Date', value: (p) => p.createdAt }] },
  { id: 'order', label: 'Order and invoice', columns: [{ label: 'Order', value: (p) => p.orderNumber }, { label: 'Invoice', value: (p) => p.invoiceNumber }] },
  { id: 'customer', label: 'Customer', columns: [{ label: 'Customer', value: (p) => p.customer.name }, { label: 'Company', value: (p) => p.customer.company }, { label: 'Type', value: (p) => p.customer.type }] },
  { id: 'money', label: 'Amounts', columns: [{ label: 'Amount', value: (p) => p.amount }, { label: 'Refunded', value: (p) => p.refundedAmount }] },
  { id: 'status', label: 'Status and verification', columns: [{ label: 'Method', value: (p) => p.method }, { label: 'Status', value: (p) => p.status }, { label: 'Verification', value: (p) => p.verification }] },
];

const TABS = [
  { value: 'SUCCEEDED', label: 'Paid' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'FAILED', label: 'Failed' },
  { value: 'REFUNDED', label: 'Refunded' },
  { value: 'NEEDS_REVIEW', label: 'To verify' },
];

const VARIANTS = {
  orders: {
    id: 'order-payments',
    eyebrow: 'Financial transactions and UK VAT invoicing',
    title: 'Order payments and invoices',
    description: 'Review order transactions, Stripe payment status, UK VAT invoices and financial exceptions.',
    cards: [
      { id: 'paid', label: 'Total paid orders', tone: 'accent', value: (d) => d.paid, caption: () => 'Settled payments', href: '/orders/payments?tab=SUCCEEDED' },
      { id: 'pending', label: 'Pending payments', value: (d) => d.pending, caption: () => 'Awaiting payment', href: '/orders/payments?tab=PENDING' },
      { id: 'failed', label: 'Failed payments', value: (d) => d.failed, caption: () => 'Need customer follow-up', href: '/orders/payments?tab=FAILED' },
      { id: 'collected', label: 'Collected payments', tone: 'signature', value: (d) => d.collected, format: formatMoney, caption: () => 'Inc VAT' },
      { id: 'invoices', label: 'Invoices generated', value: (d) => d.invoices, caption: () => 'UK VAT invoices', href: '/invoices' },
      { id: 'exceptions', label: 'Invoice exceptions', value: (d) => d.exceptions, caption: () => 'Payments to check', href: '/orders/payments?tab=NEEDS_REVIEW' },
      { id: 'refunds', label: 'Refunded payments', value: (d) => d.refundCount, caption: () => 'Full or partial', href: '/refunds' },
      { id: 'refunded', label: 'Total refunded', value: (d) => d.refunded, format: formatMoney, caption: () => 'Inc VAT' },
    ],
  },
  all: {
    id: 'payments',
    eyebrow: 'Financial operations · Stripe and BACS ledger',
    title: 'All payments and verification',
    description: 'Every payment received by card, PayPal or bank transfer, with staff verification against the provider or bank statement.',
    cards: [
      { id: 'stripe', label: 'Stripe verified', tone: 'accent', value: (d) => d.stripeVerified, format: formatMoney, caption: () => 'Webhook confirmed · GBP' },
      { id: 'bacs', label: 'UK BACS settled', value: (d) => d.bacsSettled, format: formatMoney, caption: () => 'Trade account transfers' },
      { id: 'pendingVerification', label: 'Pending verification', value: (d) => d.pendingVerification, format: formatMoney, caption: (d) => `${formatInteger(d.pendingVerificationCount)} payments`, href: '/payments?tab=NEEDS_REVIEW' },
      { id: 'duplicates', label: 'Duplicate blocks', value: (d) => d.duplicateBlocks, caption: () => 'Idempotency keys enforced' },
    ],
  },
  guest: {
    id: 'guest-payments',
    eyebrow: 'Guest checkout transactions',
    title: 'Guest payments and invoices',
    description: 'Guest checkout Stripe transactions, payment status, UK VAT invoices and refunds.',
    customerType: 'GUEST',
    cards: [
      { id: 'paid', label: 'Paid orders', tone: 'accent', value: (d) => d.paid, caption: () => 'Settled', href: '/guest-payments?tab=SUCCEEDED' },
      { id: 'pending', label: 'Pending', value: (d) => d.pending, caption: () => 'Awaiting payment', href: '/guest-payments?tab=PENDING' },
      { id: 'failed', label: 'Failed', value: (d) => d.failed, caption: () => 'Card or 3D Secure', href: '/guest-payments?tab=FAILED' },
      { id: 'collected', label: 'Collected', tone: 'signature', value: (d) => d.collected, format: formatMoney, caption: () => 'Inc VAT' },
      { id: 'invoices', label: 'Guest invoices', value: (d) => d.invoices, caption: () => 'UK VAT invoices' },
      { id: 'exceptions', label: 'Exceptions', value: (d) => d.exceptions, caption: () => 'To verify', href: '/guest-payments?tab=NEEDS_REVIEW' },
      { id: 'refunded', label: 'Refunds', value: (d) => d.refunded, format: formatMoney, caption: () => 'Inc VAT' },
    ],
  },
};

/**
 * Payment transactions: order payments (design 49), all payments and verification
 * (design 170) and guest payments (design 61) share one table and one detail drawer.
 * @param {{ variant: 'orders' | 'all' | 'guest' }} props
 */
export function PaymentsView({ variant }) {
  const v = VARIANTS[variant];
  const [open, setOpen] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const filters = (f) => ({ 'customer.type': v.customerType ?? f.customerType, verification: f.verification });

  useLayoutEffect(() => () => setOpen(null), []);

  return (
    <>
      <ListScreen
        back={variant === 'orders' ? { href: '/orders', label: 'Back to orders' } : undefined}
        id={v.id}
        eyebrow={v.eyebrow}
        title={v.title}
        description={v.description}
        actions={
          <>
            {variant !== 'all' && (
              <Button variant="secondary" icon={FileText} href="/invoices">
                Invoices
              </Button>
            )}
            <ExportButton noun="payments" fileName={`bbew-${v.id}.csv`} load={() => paymentsService.list({ filters: filters({}) })} groups={exportGroups} />
          </>
        }
        kpis={{ label: 'Payment summary', cards: v.cards, load: () => paymentsService.summary({ customerType: v.customerType }), initialCount: 4 }}
        tabs={TABS}
        tabLabel="Payment status"
        load={({ tab, q, filters: f }) => paymentsService.list({ tab, q, filters: filters(f) })}
        counts={({ q, filters: f }) => paymentsService.counts({ q, filters: filters(f) })}
        searchPlaceholder="Search reference, order, invoice or customer…"
        filters={[
          ...(v.customerType ? [] : [{ key: 'customerType', label: 'Customer type', options: customerTypeOptions }]),
          { key: 'verification', label: 'Verification', options: statusOptions(VERIFICATION_STATUSES, 'Any verification', (s) => VERIFICATION_LABELS[s]) },
        ]}
        columns={columns}
        onRowOpen={(p) => setOpen(p)}
        caption="Payment transactions"
        reloadKey={reloadKey}
      />
      <PaymentDrawer
        payment={open}
        onClose={() => setOpen(null)}
        onChange={(p) => {
          setOpen(p);
          setReloadKey((k) => k + 1);
        }}
      />
    </>
  );
}

/** Payment details drawer: provider data, verification and links (designs 49, 170, 174). */
export function PaymentDrawer({ payment, onClose, onChange }) {
  const { toast } = useToast();
  const dialogs = useDialogs();
  const [syncing, setSyncing] = useState(false);
  const p = payment;

  return (
    <>
      <Dialog
        open={Boolean(p)}
        onClose={onClose}
        size="drawer"
        title={p ? `Payment ${p.reference}` : 'Payment'}
        description={p ? `${p.provider} · #${p.orderNumber}` : undefined}
        footer={
          p && (
            <>
              <Button variant="secondary" icon={Receipt} href={`/payments/receipt?id=${p.id}`}>
                Receipt
              </Button>
              {p.verification !== 'VERIFIED' && p.status !== 'FAILED' && (
                <Button icon={BadgeCheck} onClick={() => dialogs.open('verify')}>
                  Verify payment
                </Button>
              )}
            </>
          )
        }
      >
        {p && (
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap gap-1.5">
              <StatusBadge status={p.status} />
              <StatusBadge status={p.verification} label={VERIFICATION_LABELS[p.verification]} />
            </div>
            {p.failureReason && (
              <p role="status" className="rounded-md border border-danger/40 bg-danger-soft p-3 text-body text-fg">
                {p.failureReason}
              </p>
            )}
            <DefinitionList
              items={[
                { label: 'Provider', value: `${p.provider}${p.cardLast4 ? ` (•••• ${p.cardLast4})` : ''}` },
                { label: 'Method', value: PAYMENT_METHOD_LABELS[p.method] ?? p.method },
                { label: 'Amount', value: `${formatMoney(p.amount)} GBP` },
                { label: 'Refunded', value: formatMoney(p.refundedAmount) },
                { label: 'Transaction date', value: formatDateTime(p.createdAt) },
                { label: 'Last sync', value: formatDateTime(p.lastSyncedAt) },
                { label: 'Customer', value: `${p.customer.company ?? p.customer.name} (${p.customer.code})`, wide: true },
                { label: 'Order', value: `#${p.orderNumber}` },
                { label: 'Invoice', value: p.invoiceNumber ?? 'Not issued' },
                ...(p.verifiedBy ? [{ label: 'Verified by', value: `${p.verifiedBy} · ${formatDateTime(p.verifiedAt)}`, wide: true }] : []),
                ...(p.verificationNote ? [{ label: 'Verification note', value: p.verificationNote, wide: true }] : []),
              ]}
            />
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" icon={ExternalLink} href={`/orders/view?id=${p.orderId}`}>
                Open order
              </Button>
              {p.invoiceNumber && (
                <Button variant="secondary" size="sm" icon={FileText} href={`/invoices?q=${p.invoiceNumber}`}>
                  Open invoice
                </Button>
              )}
              <Button
                variant="secondary"
                size="sm"
                icon={RefreshCw}
                loading={syncing}
                onClick={async () => {
                  setSyncing(true);
                  const next = await paymentsService.sync(p.id);
                  setSyncing(false);
                  onChange(next);
                  toast({ title: 'Payment synchronised', description: `${p.provider} reports ${next.status.toLowerCase().replace(/_/g, ' ')}.` });
                }}
              >
                Sync with {p.provider}
              </Button>
              {p.verification !== 'NEEDS_REVIEW' && (
                <Button variant="ghost" size="sm" icon={Flag} onClick={() => dialogs.open('flag')}>
                  Flag for review
                </Button>
              )}
            </div>
          </div>
        )}
      </Dialog>

      <ActionDialog
        open={dialogs.is('verify')}
        onClose={dialogs.close}
        title="Verify payment"
        description={p && `Confirm ${formatMoney(p.amount)} (${p.reference}) matches the ${p.provider === 'Bank transfer' ? 'bank statement' : `${p.provider} settlement`}.`}
        confirmLabel="Mark verified"
        noteLabel="Note (optional)"
        notePlaceholder="e.g. Matched to Barclays statement line 12/12"
        onConfirm={async ({ note }) => onChange(await paymentsService.verify(p.id, note))}
        successMessage="Payment verified"
      />
      <ActionDialog
        open={dialogs.is('flag')}
        onClose={dialogs.close}
        title="Flag payment for review"
        confirmLabel="Flag payment"
        tone="danger"
        noteLabel="What needs checking?"
        noteRequired
        onConfirm={async ({ note }) => onChange(await paymentsService.flag(p.id, note))}
        successMessage="Payment flagged"
      />
    </>
  );
}
