'use client';

import { Plus } from 'lucide-react';

import { CUSTOMER_TYPE_LABELS, CustomerCell, date, money } from '@/components/screens/cells';
import { ExportButton } from '@/components/screens/ExportDialog';
import { ListScreen } from '@/components/screens/ListScreen';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Stacked } from '@/components/ui/DataTable';
import { formatMoney, formatPercent, humanize } from '@/lib/format';
import { revenueEntriesService } from '@/lib/services/revenueEntries';

export const ENTRY_LABELS = { DRAFT: 'Draft', PENDING_APPROVAL: 'Pending approval', POSTED: 'Posted', REJECTED: 'Rejected', REVERSED: 'Reversed' };
export const TYPE_LABELS = { ...CUSTOMER_TYPE_LABELS, OTHER: 'Other revenue' };

const columns = [
  { key: 'ref', header: 'Entry', primary: true, cell: (e) => <Stacked main={e.reference} detail={humanize(e.type)} mono /> },
  { key: 'customer', header: 'Customer', mobile: 'subtitle', cell: (e) => <CustomerCell customer={e.customer} /> },
  { key: 'type', header: 'Customer type', cell: (e) => <Badge tone="neutral">{TYPE_LABELS[e.customerType]}</Badge> },
  { key: 'source', header: 'Revenue source', cell: (e) => <Stacked main={e.source.label} detail={e.source.code} /> },
  { key: 'date', header: 'Recognised', cell: (e) => date(e.recognitionDate) },
  { key: 'net', header: 'Net', align: 'right', cell: (e) => money(e.net) },
  { key: 'vat', header: 'VAT', align: 'right', cell: (e) => money(e.vat) },
  { key: 'gross', header: 'Gross', align: 'right', mobile: 'end', cell: (e) => money(e.gross) },
  { key: 'payment', header: 'Payment', cell: (e) => <StatusBadge status={e.verification} /> },
  { key: 'status', header: 'Status', mobile: 'end', cell: (e) => <StatusBadge status={e.status} label={ENTRY_LABELS[e.status]} /> },
];

const exportGroups = [
  { id: 'ref', label: 'Entry and date', required: true, columns: [{ label: 'Entry', value: (e) => e.reference }, { label: 'Recognised', value: (e) => e.recognitionDate }, { label: 'Type', value: (e) => e.type }] },
  { id: 'customer', label: 'Customer and source', columns: [{ label: 'Customer', value: (e) => e.customer.name }, { label: 'Customer type', value: (e) => e.customerType }, { label: 'Source', value: (e) => `${e.source.code} ${e.source.label}` }] },
  { id: 'money', label: 'Net, VAT and gross', columns: [{ label: 'Net', value: (e) => e.net }, { label: 'VAT', value: (e) => e.vat }, { label: 'Gross', value: (e) => e.gross }] },
  { id: 'status', label: 'Status and payment', columns: [{ label: 'Status', value: (e) => e.status }, { label: 'Verification', value: (e) => e.verification }, { label: 'Payment reference', value: (e) => e.paymentReference }] },
];

const CARDS = [
  { id: 'total', label: 'Total revenue entries', tone: 'accent', value: (d) => d.total, href: '/revenue-entries' },
  { id: 'today', label: "Today's manual revenue", value: (d) => d.today, format: formatMoney, caption: () => 'Net, excluding VAT' },
  { id: 'month', label: 'Manual revenue (30 days)', tone: 'signature', value: (d) => d.month, format: formatMoney, caption: () => 'Posted, net' },
  { id: 'pending', label: 'Pending approval', value: (d) => d.pending, caption: () => 'Review approval queue', href: '/revenue-entries?tab=PENDING_APPROVAL' },
  { id: 'year', label: 'Manual revenue (12 months)', value: (d) => d.year, format: formatMoney },
  { id: 'trade', label: 'Trade accounts (30 days)', value: (d) => d.trade, format: formatMoney, caption: (d) => `${formatPercent(Number(d.trade), Number(d.month) || 1)} of net` },
  { id: 'regular', label: 'Regular customers (30 days)', value: (d) => d.regular, format: formatMoney },
  { id: 'other', label: 'Other revenue (30 days)', value: (d) => d.other, format: formatMoney },
  { id: 'posted', label: 'Approved and posted', value: (d) => d.posted, href: '/revenue-entries?tab=POSTED' },
  { id: 'drafts', label: 'Draft entries', value: (d) => d.drafts, caption: () => 'Awaiting submission', href: '/revenue-entries?tab=DRAFT' },
  { id: 'excluded', label: 'Rejected or reversed', value: (d) => d.excluded, caption: () => 'Excluded from revenue' },
  { id: 'verified', label: 'Verified payments', value: (d) => d.verified, caption: () => 'Matched to bank or card' },
];

/** All revenue entries, design 132. */
export function RevenueEntriesView() {
  return (
    <ListScreen
      id="revenue-entries"
      eyebrow="Finance · revenue entry management"
      title="All revenue entries"
      description="Manual revenue outside website orders. Recognised revenue excludes VAT and non-revenue receipts such as deposits. Posted entries are corrected by reversal, never edited."
      actions={
        <>
          <ExportButton noun="revenue entries" fileName="bbew-revenue-entries.csv" load={() => revenueEntriesService.list()} groups={exportGroups} />
          <Button icon={Plus} href="/revenue-entries/new">
            Add entry
          </Button>
        </>
      }
      kpis={{ label: 'Manual revenue summary', cards: CARDS, load: revenueEntriesService.summary, initialCount: 4 }}
      tabs={[
        { value: 'POSTED', label: 'Posted' },
        { value: 'PENDING_APPROVAL', label: 'Pending approval' },
        { value: 'DRAFT', label: 'Drafts' },
        { value: 'UNVERIFIED', label: 'Payment unverified' },
        { value: 'REJECTED', label: 'Rejected' },
        { value: 'REVERSED', label: 'Reversed' },
      ]}
      tabLabel="Entry status"
      load={({ tab, q, filters }) => revenueEntriesService.list({ tab, q, filters: { customerType: filters.customerType } })}
      counts={({ q, filters }) => revenueEntriesService.counts({ q, filters: { customerType: filters.customerType } })}
      searchPlaceholder="Search entry, customer, payment reference or description…"
      filters={[{ key: 'customerType', label: 'Customer type', options: [{ value: 'ALL', label: 'All customer types' }, ...Object.entries(TYPE_LABELS).map(([value, label]) => ({ value, label }))] }]}
      columns={columns}
      rowHref={(e) => (e.status === 'DRAFT' ? `/revenue-entries/edit?id=${e.id}` : `/revenue-entries/view?id=${e.id}`)}
      caption="Revenue entries"
    />
  );
}
