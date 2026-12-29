'use client';

import { BadgeCheck, ExternalLink, FileText, Flag, Receipt, RefreshCw, RotateCcw } from 'lucide-react';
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
import { errorMessage } from '@/lib/api/errors';
import { useAuth } from '@/lib/auth/AuthProvider';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { formatDateTime, formatInteger, formatMoney } from '@/lib/format';
import { useIdempotencyKey } from '@/lib/hooks/useIdempotencyKey';
import { canRefundWhole, PAYMENT_FEATURES, PAYMENT_METHOD_LABELS, paymentsService, VERIFICATION_STATUSES } from '@/lib/services/payments';

import { ReconciliationPanels } from './ReconciliationPanels';

const VERIFICATION_LABELS = { VERIFIED: 'Verified', UNVERIFIED: 'Awaiting bank match', NEEDS_REVIEW: 'Needs review' };

const columns = [
  { key: 'ref', header: 'Transaction ref', primary: true, cell: (p) => <span className="font-mono text-meta">{p.reference}</span> },
  { key: 'order', header: 'Order / invoice', mobile: 'subtitle', cell: (p) => <Stacked main={`#${p.orderNumber}`} detail={p.invoiceNumber ?? 'No invoice'} /> },
  { key: 'customer', header: 'Customer', cell: (p) => <CustomerCell customer={p.customer} /> },
  { key: 'type', header: 'Type', cell: (p) => <CustomerTypeBadge type={p.customer?.type} /> },
  { key: 'method', header: 'Method', cell: (p) => <Stacked main={PAYMENT_METHOD_LABELS[p.method] ?? p.method} detail={p.cardLast4 ? `•••• ${p.cardLast4}` : p.provider} /> },
  { key: 'date', header: 'Date', cell: (p) => dateTime(p.createdAt) },
  { key: 'amount', header: 'Amount', align: 'right', mobile: 'end', cell: (p) => money(p.amount) },
  { key: 'status', header: 'Payment', mobile: 'end', cell: (p) => <StatusBadge status={p.status} /> },
  // Staff verification is mock only: the API has none.
  ...(PAYMENT_FEATURES.verification ? [{ key: 'verification', header: 'Verification', cell: (p) => <StatusBadge status={p.verification} label={VERIFICATION_LABELS[p.verification]} /> }] : []),
];

const exportGroups = [
  { id: 'ref', label: 'Reference and date', required: true, columns: [{ label: 'Reference', value: (p) => p.reference }, { label: 'Date', value: (p) => p.createdAt }] },
  { id: 'order', label: 'Order and invoice', columns: [{ label: 'Order', value: (p) => p.orderNumber }, { label: 'Invoice', value: (p) => p.invoiceNumber }] },
  { id: 'customer', label: 'Customer', columns: [{ label: 'Customer', value: (p) => p.customer?.name }, { label: 'Company', value: (p) => p.customer?.company }, { label: 'Type', value: (p) => p.customer?.type }] },
  { id: 'money', label: 'Amounts', columns: [{ label: 'Amount', value: (p) => p.amount }, { label: 'Refunded', value: (p) => p.refundedAmount }] },
  { id: 'status', label: 'Method and status', columns: [{ label: 'Method', value: (p) => p.method }, { label: 'Status', value: (p) => p.status }, ...(PAYMENT_FEATURES.verification ? [{ label: 'Verification', value: (p) => p.verification }] : [])] },
];

const TABS = [
  { value: 'SUCCEEDED', label: 'Paid' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'FAILED', label: 'Failed' },
  { value: 'CANCELLED', label: 'Cancelled' },
  { value: 'HELD', label: 'Held' },
  { value: 'REFUNDED', label: 'Refunded' },
  ...(PAYMENT_FEATURES.verification ? [{ value: 'NEEDS_REVIEW', label: 'To verify' }] : []),
];

/** Live money figures cover a period; the mock's cover everything. */
const forPeriod = (text) => (d) => (d.period ? `${text}, ${d.period}` : text);

const VARIANTS = {
  orders: {
    id: 'order-payments',
    eyebrow: 'Financial transactions and UK VAT invoicing',
    title: 'Order payments and invoices',
    description: 'Review order transactions, Stripe payment status, UK VAT invoices and financial exceptions.',
    cards: [
      { id: 'paid', label: 'Total paid orders', value: (d) => d.paid, caption: () => 'Settled payments', href: '/orders/payments?tab=SUCCEEDED' },
      { id: 'pending', label: 'Pending payments', value: (d) => d.pending, caption: () => 'Awaiting payment', href: '/orders/payments?tab=PENDING' },
      { id: 'failed', label: 'Failed payments', value: (d) => d.failed, caption: () => 'Need customer follow-up', href: '/orders/payments?tab=FAILED' },
      { id: 'collected', label: 'Collected payments', value: (d) => d.collected, format: formatMoney, caption: forPeriod('Inc VAT') },
      { id: 'invoices', label: 'Invoices generated', value: (d) => d.invoices, caption: () => 'UK VAT invoices', href: '/invoices' },
      { id: 'exceptions', label: 'Held payments', value: (d) => d.held, caption: () => 'Duplicate or wrong amount', href: '/orders/payments?tab=HELD' },
      { id: 'refunds', label: 'Refunded payments', value: (d) => d.refundCount, caption: () => 'Full or partial', href: '/refunds' },
      { id: 'refunded', label: 'Total refunded', value: (d) => d.refunded, format: formatMoney, caption: forPeriod('Inc VAT') },
    ],
  },
  all: {
    id: 'payments',
    eyebrow: 'Financial operations · Stripe and BACS ledger',
    title: 'All payments and verification',
    description: 'Every payment attempt, checked with the provider. Money taken twice or in the wrong amount is held until it is refunded.',
    cards: [
      { id: 'stripe', label: 'Stripe received', value: (d) => d.stripeReceived, format: formatMoney, caption: forPeriod('Confirmed by Stripe') },
      { id: 'bacs', label: 'UK BACS settled', value: (d) => d.bacsSettled, format: formatMoney, caption: () => 'Trade account transfers' },
      { id: 'pendingVerification', label: 'Pending verification', value: (d) => d.pendingVerification, format: formatMoney, caption: (d) => `${formatInteger(d.pendingVerificationCount)} payments`, href: PAYMENT_FEATURES.verification ? '/payments?tab=NEEDS_REVIEW' : undefined },
      { id: 'held', label: 'Held payments', value: (d) => d.held, caption: () => 'Duplicate or wrong amount', href: '/payments?tab=HELD' },
    ],
  },
  guest: {
    id: 'guest-payments',
    eyebrow: 'Guest checkout transactions',
    title: 'Guest payments and invoices',
    description: 'Guest checkout Stripe transactions, payment status, UK VAT invoices and refunds.',
    customerType: 'GUEST',
    cards: [
      { id: 'paid', label: 'Paid orders', value: (d) => d.paid, caption: () => 'Settled', href: '/guest-payments?tab=SUCCEEDED' },
      { id: 'pending', label: 'Pending', value: (d) => d.pending, caption: () => 'Awaiting payment', href: '/guest-payments?tab=PENDING' },
      { id: 'failed', label: 'Failed', value: (d) => d.failed, caption: () => 'Card or 3D Secure', href: '/guest-payments?tab=FAILED' },
      { id: 'collected', label: 'Collected', value: (d) => d.collected, format: formatMoney, caption: () => 'Inc VAT' },
      { id: 'invoices', label: 'Guest invoices', value: (d) => d.invoices, caption: () => 'UK VAT invoices' },
      { id: 'exceptions', label: 'Held payments', value: (d) => d.held, caption: () => 'Duplicate or wrong amount', href: '/guest-payments?tab=HELD' },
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
  const { toast } = useToast();
  const [open, setOpen] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const filters = (f) => ({ 'customer.type': v.customerType ?? f.customerType, verification: f.verification });

  useLayoutEffect(() => () => setOpen(null), []);

  const openById = async (id) => {
    try {
      setOpen(await paymentsService.get(id));
    } catch (error) {
      toast({ title: 'Could not open the payment', description: errorMessage(error), tone: 'danger' });
    }
  };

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
        insights={variant === 'all' ? <ReconciliationPanels reloadKey={reloadKey} onOpenPayment={openById} /> : undefined}
        tabs={TABS}
        tabLabel="Payment status"
        load={({ tab, q, filters: f }) => paymentsService.list({ tab, q, filters: filters(f) })}
        counts={({ q, filters: f }) => paymentsService.counts({ q, filters: filters(f) })}
        searchPlaceholder="Search reference, order, invoice or customer…"
        filters={[
          ...(v.customerType ? [] : [{ key: 'customerType', label: 'Customer type', options: customerTypeOptions }]),
          ...(PAYMENT_FEATURES.verification ? [{ key: 'verification', label: 'Verification', options: statusOptions(VERIFICATION_STATUSES, 'Any verification', (s) => VERIFICATION_LABELS[s]) }] : []),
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

/** Payment details drawer: provider data, held-payment refund, verification (mock) and links (designs 49, 170, 174). */
export function PaymentDrawer({ payment, onClose, onChange }) {
  const { toast } = useToast();
  const dialogs = useDialogs();
  const { can } = useAuth();
  const refundKey = useIdempotencyKey();
  const [syncing, setSyncing] = useState(false);
  const p = payment;
  const verifiable = Boolean(p?.verification);
  const invoiceId = p ? paymentsService.invoiceId(p) : null;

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
              {p.status === 'SUCCEEDED' && (
                <Button variant="secondary" icon={Receipt} href={`/payments/receipt?id=${p.id}`}>
                  Receipt
                </Button>
              )}
              {canRefundWhole(p) && can(PERMISSIONS.REFUNDS_CREATE) && (
                <Button icon={RotateCcw} onClick={() => dialogs.open('refund')}>
                  Refund payment
                </Button>
              )}
              {verifiable && p.verification !== 'VERIFIED' && ['SUCCEEDED', 'PENDING'].includes(p.status) && (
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
              {verifiable && <StatusBadge status={p.verification} label={VERIFICATION_LABELS[p.verification]} />}
            </div>
            {canRefundWhole(p) && (
              <p role="status" className="rounded-md border border-warning/40 bg-warning-soft p-3 text-body text-fg">
                {p.status === 'DUPLICATE' ? 'The order was already paid, so this second payment is held.' : 'The provider took a different amount from the order total, so this payment is held.'} Refund it to give the money back.
              </p>
            )}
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
                ...(p.providerAmount ? [{ label: 'Amount the provider took', value: `${formatMoney(p.providerAmount)} GBP` }] : []),
                { label: 'Refunded', value: formatMoney(p.refundedAmount) },
                { label: 'Transaction date', value: formatDateTime(p.createdAt) },
                { label: 'Last sync', value: formatDateTime(p.lastSyncedAt) },
                { label: 'Customer', value: p.customer ? `${p.customer.company ?? p.customer.name}${p.customer.code ? ` (${p.customer.code})` : ''}` : '—', wide: true },
                { label: 'Order', value: `#${p.orderNumber}` },
                { label: 'Invoice', value: p.invoiceNumber ?? 'Not issued' },
                ...(verifiable ? [] : [{ label: 'Staff verification', value: 'Not available yet' }]),
                ...(p.verifiedBy ? [{ label: 'Verified by', value: `${p.verifiedBy} · ${formatDateTime(p.verifiedAt)}`, wide: true }] : []),
                ...(p.verificationNote ? [{ label: 'Verification note', value: p.verificationNote, wide: true }] : []),
              ]}
            />
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" icon={ExternalLink} href={`/orders/view?id=${p.orderId}`}>
                Open order
              </Button>
              {invoiceId && (
                <Button variant="secondary" size="sm" icon={FileText} href={`/invoices/view?id=${invoiceId}`}>
                  Open invoice
                </Button>
              )}
              {can(PERMISSIONS.PAYMENTS_EDIT) && <Button
                variant="secondary"
                size="sm"
                icon={RefreshCw}
                loading={syncing}
                onClick={async () => {
                  setSyncing(true);
                  try {
                    const next = await paymentsService.sync(p.id);
                    onChange(next);
                    toast({ title: 'Payment synchronised', description: `${p.provider} reports ${next.status.toLowerCase().replace(/_/g, ' ')}.` });
                  } catch (error) {
                    toast({ title: 'Could not sync the payment', description: errorMessage(error), tone: 'danger' });
                  } finally {
                    setSyncing(false);
                  }
                }}
              >
                Sync with {p.provider}
              </Button>}
              {verifiable && p.verification !== 'NEEDS_REVIEW' && (
                <Button variant="ghost" size="sm" icon={Flag} onClick={() => dialogs.open('flag')}>
                  Flag for review
                </Button>
              )}
            </div>
          </div>
        )}
      </Dialog>

      <ActionDialog
        open={dialogs.is('refund')}
        onClose={dialogs.close}
        title="Refund held payment"
        description={p && `Gives back the whole ${formatMoney(p.providerAmount ?? p.amount)} through ${p.provider}. The order's own payment is not touched. This cannot be undone.`}
        confirmLabel="Refund payment"
        tone="danger"
        noteLabel="Reason"
        noteRequired
        notePlaceholder="e.g. Customer paid twice"
        onConfirm={async ({ note }) => {
          const reason = note.slice(0, 500);
          const next = await paymentsService.refundHeld(p.id, { reason, idempotencyKey: refundKey.keyFor([p.id, reason]) });
          refundKey.done();
          onChange(next);
          // The provider may take a while or refuse: the payment shows only what has gone back.
          if (canRefundWhole(next)) toast({ title: 'Refund not finished yet', description: 'Check its status on the Refunds screen.', tone: 'warning' });
          else toast({ title: 'Payment refunded', tone: 'success' });
        }}
      />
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
