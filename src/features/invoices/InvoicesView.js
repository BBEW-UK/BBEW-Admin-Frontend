'use client';

import { CheckCircle2, Plus } from 'lucide-react';
import { useLayoutEffect, useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { ActionDialog } from '@/components/screens/ActionDialog';
import { toastBulkResult } from '@/components/screens/bulk';
import { CustomerCell, CustomerTypeBadge, date, money } from '@/components/screens/cells';
import { ExportButton } from '@/components/screens/ExportDialog';
import { ListScreen } from '@/components/screens/ListScreen';
import { PeriodExportButton } from '@/components/screens/PeriodExportButton';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Stacked } from '@/components/ui/DataTable';
import { useAuth } from '@/lib/auth/AuthProvider';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { formatMoney, formatMoneyShort } from '@/lib/format';
import { INVOICE_FEATURES, INVOICE_TABS, invoicesService } from '@/lib/services/invoices';

export const INVOICE_LABELS = { DRAFT: 'Draft', ISSUED: 'Issued', PARTIALLY_PAID: 'Part paid', PAID: 'Paid', OVERDUE: 'Overdue', UNPAID: 'Unpaid', CREDITED: 'Credited', VOID: 'Void' };

/** Terms, balances and drafts are mock only: live invoices are issued already paid. */
const manual = INVOICE_FEATURES.manual;

const columns = [
  { key: 'number', header: 'Invoice', primary: true, cell: (i) => <span className="font-mono text-meta">{i.number}</span> },
  { key: 'order', header: manual ? 'Order / PO' : 'Order', mobile: 'subtitle', cell: (i) => (manual ? <Stacked main={i.orderNumber ? i.orderNumber : 'Manual invoice'} detail={i.poReference ?? '—'} /> : i.orderNumber) },
  { key: 'customer', header: 'Customer', cell: (i) => <CustomerCell customer={i.customer} /> },
  { key: 'type', header: 'Type', cell: (i) => <CustomerTypeBadge type={i.customer.type} /> },
  { key: 'issued', header: 'Issued', cell: (i) => date(i.issuedAt) },
  ...(manual
    ? [
        { key: 'due', header: 'Due', cell: (i) => date(i.dueAt) },
        { key: 'total', header: 'Total inc VAT', align: 'right', cell: (i) => money(i.totalIncVat) },
        { key: 'balance', header: 'Balance', align: 'right', mobile: 'end', cell: (i) => money(i.balance) },
      ]
    : [
        { key: 'net', header: 'Net', align: 'right', cell: (i) => money(i.netExVat) },
        { key: 'vat', header: 'VAT', align: 'right', cell: (i) => money(i.vatAmount) },
        { key: 'total', header: 'Total inc VAT', align: 'right', mobile: 'end', cell: (i) => money(i.totalIncVat) },
      ]),
  { key: 'status', header: 'Status', mobile: 'end', cell: (i) => <StatusBadge status={i.status} label={INVOICE_LABELS[i.status]} /> },
];

const exportGroups = [
  { id: 'ref', label: 'Invoice and dates', required: true, columns: [{ label: 'Invoice', value: (i) => i.number }, { label: 'Issued', value: (i) => i.issuedAt }, { label: 'Due', value: (i) => i.dueAt }] },
  { id: 'customer', label: 'Customer', columns: [{ label: 'Customer', value: (i) => i.customer.name }, { label: 'Company', value: (i) => i.customer.company }, { label: 'Order', value: (i) => i.orderNumber }, { label: 'PO', value: (i) => i.poReference }] },
  { id: 'vat', label: 'Net, VAT and total', columns: [{ label: 'Subtotal ex VAT', value: (i) => i.subtotalExVat }, { label: 'VAT', value: (i) => i.vatAmount }, { label: 'Total inc VAT', value: (i) => i.totalIncVat }] },
  { id: 'payment', label: 'Payments and balance', columns: [{ label: 'Paid', value: (i) => i.amountPaid }, { label: 'Balance', value: (i) => i.balance }, { label: 'Status', value: (i) => i.status }] },
];

const CARDS = [
  { id: 'total', label: 'All invoices', value: (d) => d.total, caption: (d) => (manual ? `${d.draft} drafts` : `${d.recent} in the last 30 days`), href: '/invoices' },
  { id: 'outstanding', label: 'Outstanding balance', value: (d) => d.outstanding, format: formatMoney, caption: () => 'Issued and unpaid, inc VAT' },
  { id: 'overdue', label: 'Overdue', value: (d) => d.overdueValue, format: formatMoney, caption: (d) => `${d.overdue} invoices past due` },
  { id: 'vat', label: 'VAT on paid invoices', value: (d) => d.vatCollected, format: formatMoney, caption: (d) => `On ${formatMoneyShort(d.paidValue)} paid` },
];

/** All invoices, design 153. */
export function InvoicesView() {
  const { can } = useAuth();
  const { toast } = useToast();
  const [reloadKey, setReloadKey] = useState(0);
  /** The selected drafts while the approval is being confirmed. */
  const [approving, setApproving] = useState(null);
  useLayoutEffect(() => () => setApproving(null), []);
  const count = approving?.ids.length ?? 0;
  return (
    <>
    <ListScreen
      id="invoices"
      eyebrow="Financial operations · UK VAT invoicing"
      title="All invoices"
      description={
        manual
          ? 'UK VAT invoices for orders and manual Trade billing. One primary invoice per order; corrections are made with credit notes.'
          : 'UK VAT invoices, issued automatically when an order is paid. An issued invoice never changes; refunds correct it with a credit note.'
      }
      actions={
        <>
          {manual ? (
            <ExportButton noun="invoices" fileName="bbew-invoices.csv" load={() => invoicesService.list()} groups={exportGroups} />
          ) : (
            can(PERMISSIONS.INVOICES_EXPORT) && <PeriodExportButton noun="invoices" fileName="bbew-invoices.csv" download={invoicesService.exportCsv} />
          )}
          <Button icon={Plus} href="/invoices/new">
            Draft invoice
          </Button>
        </>
      }
      kpis={{ label: 'Invoice summary', cards: CARDS, load: invoicesService.summary }}
      tabs={manual ? INVOICE_TABS : undefined}
      tabLabel="Invoice type"
      load={invoicesService.list}
      counts={invoicesService.counts}
      searchPlaceholder={manual ? 'Search invoice, order, PO reference or customer…' : 'Search invoice, order or customer…'}
      columns={columns}
      rowHref={(i) => (i.status === 'DRAFT' ? `/invoices/edit?id=${i.id}` : `/invoices/view?id=${i.id}`)}
      caption="Invoices"
      reloadKey={reloadKey}
      bulkActions={
        manual
          ? (rows, clear) => {
              const drafts = rows.filter((i) => i.status === 'DRAFT');
              return (
                <Button size="sm" icon={CheckCircle2} disabled={!drafts.length} onClick={() => setApproving({ ids: drafts.map((i) => i.id), skipped: rows.length - drafts.length, clear })}>
                  {drafts.length ? `Approve ${drafts.length} ${drafts.length === 1 ? 'draft' : 'drafts'}` : 'No drafts selected'}
                </Button>
              );
            }
          : undefined
      }
    />
    <ActionDialog
      open={Boolean(approving)}
      onClose={() => setApproving(null)}
      title={`Approve ${count} draft ${count === 1 ? 'invoice' : 'invoices'}?`}
      description={`Approved drafts are issued to their customers and can no longer be edited.${approving?.skipped ? ` ${approving.skipped} selected ${approving.skipped === 1 ? 'invoice is' : 'invoices are'} not a draft and will not change.` : ''}`}
      confirmLabel="Approve"
      onConfirm={async () => {
        const result = await invoicesService.issueMany(approving.ids);
        toastBulkResult(toast, result, { one: 'invoice', many: 'invoices', done: 'approved' });
        approving.clear();
        setReloadKey((k) => k + 1);
      }}
    />
    </>
  );
}
