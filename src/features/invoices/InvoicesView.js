'use client';

import { Plus } from 'lucide-react';

import { CustomerCell, CustomerTypeBadge, customerTypeOptions, date, money } from '@/components/screens/cells';
import { ExportButton } from '@/components/screens/ExportDialog';
import { ListScreen } from '@/components/screens/ListScreen';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Stacked } from '@/components/ui/DataTable';
import { formatMoney } from '@/lib/format';
import { INVOICE_STATUSES, invoicesService } from '@/lib/services/invoices';

export const INVOICE_LABELS = { DRAFT: 'Draft', ISSUED: 'Issued', PARTIALLY_PAID: 'Part paid', PAID: 'Paid', OVERDUE: 'Overdue', UNPAID: 'Unpaid', CREDITED: 'Credited', VOID: 'Void' };

const columns = [
  { key: 'number', header: 'Invoice', primary: true, cell: (i) => <span className="font-mono text-meta">{i.number}</span> },
  { key: 'order', header: 'Order / PO', mobile: 'subtitle', cell: (i) => <Stacked main={i.orderNumber ? `#${i.orderNumber}` : 'Manual invoice'} detail={i.poReference ?? '—'} /> },
  { key: 'customer', header: 'Customer', cell: (i) => <CustomerCell customer={i.customer} /> },
  { key: 'type', header: 'Type', cell: (i) => <CustomerTypeBadge type={i.customer.type} /> },
  { key: 'issued', header: 'Issued', cell: (i) => date(i.issuedAt) },
  { key: 'due', header: 'Due', cell: (i) => date(i.dueAt) },
  { key: 'total', header: 'Total inc VAT', align: 'right', cell: (i) => money(i.totalIncVat) },
  { key: 'balance', header: 'Balance', align: 'right', mobile: 'end', cell: (i) => money(i.balance) },
  { key: 'status', header: 'Status', mobile: 'end', cell: (i) => <StatusBadge status={i.status} label={INVOICE_LABELS[i.status]} /> },
];

const exportGroups = [
  { id: 'ref', label: 'Invoice and dates', required: true, columns: [{ label: 'Invoice', value: (i) => i.number }, { label: 'Issued', value: (i) => i.issuedAt }, { label: 'Due', value: (i) => i.dueAt }] },
  { id: 'customer', label: 'Customer', columns: [{ label: 'Customer', value: (i) => i.customer.name }, { label: 'Company', value: (i) => i.customer.company }, { label: 'Order', value: (i) => i.orderNumber }, { label: 'PO', value: (i) => i.poReference }] },
  { id: 'vat', label: 'Net, VAT and total', columns: [{ label: 'Subtotal ex VAT', value: (i) => i.subtotalExVat }, { label: 'VAT', value: (i) => i.vatAmount }, { label: 'Total inc VAT', value: (i) => i.totalIncVat }] },
  { id: 'payment', label: 'Payments and balance', columns: [{ label: 'Paid', value: (i) => i.amountPaid }, { label: 'Balance', value: (i) => i.balance }, { label: 'Status', value: (i) => i.status }] },
];

const CARDS = [
  { id: 'total', label: 'All invoices', tone: 'accent', value: (d) => d.total, caption: (d) => `${d.draft} drafts`, href: '/invoices' },
  { id: 'outstanding', label: 'Outstanding balance', value: (d) => d.outstanding, format: formatMoney, caption: () => 'Issued and unpaid, inc VAT' },
  { id: 'overdue', label: 'Overdue', value: (d) => d.overdueValue, format: formatMoney, caption: (d) => `${d.overdue} invoices past due`, href: '/invoices?tab=OVERDUE' },
  { id: 'vat', label: 'VAT on paid invoices', tone: 'signature', value: (d) => d.vatCollected, format: formatMoney, caption: (d) => `On ${formatMoney(d.paidValue)} paid` },
];

/** All invoices, design 153. */
export function InvoicesView() {
  return (
    <ListScreen
      id="invoices"
      eyebrow="Financial operations · UK VAT invoicing"
      title="All invoices"
      description="UK VAT invoices for orders and manual Trade billing. One primary invoice per order; corrections are made with credit notes."
      actions={
        <>
          <ExportButton noun="invoices" fileName="bbew-invoices.csv" load={() => invoicesService.list()} groups={exportGroups} />
          <Button icon={Plus} href="/invoices/new">
            Draft invoice
          </Button>
        </>
      }
      kpis={{ label: 'Invoice summary', cards: CARDS, load: invoicesService.summary }}
      tabs={INVOICE_STATUSES.map((s) => ({ value: s, label: INVOICE_LABELS[s] }))}
      tabLabel="Invoice status"
      load={({ tab, q, filters }) => invoicesService.list({ tab, q, filters: { 'customer.type': filters.customerType } })}
      counts={({ q, filters }) => invoicesService.counts({ q, filters: { 'customer.type': filters.customerType } })}
      searchPlaceholder="Search invoice, order, PO reference or customer…"
      filters={[{ key: 'customerType', label: 'Customer type', options: customerTypeOptions }]}
      columns={columns}
      rowHref={(i) => (i.status === 'DRAFT' ? `/invoices/edit?id=${i.id}` : `/invoices/view?id=${i.id}`)}
      caption="Invoices"
    />
  );
}
