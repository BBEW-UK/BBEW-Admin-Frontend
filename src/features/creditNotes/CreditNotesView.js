'use client';

import { Plus, RotateCcw } from 'lucide-react';

import { CustomerCell, date, money } from '@/components/screens/cells';
import { ExportButton } from '@/components/screens/ExportDialog';
import { ListScreen } from '@/components/screens/ListScreen';
import { PeriodExportButton } from '@/components/screens/PeriodExportButton';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/lib/auth/AuthProvider';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { formatMoney } from '@/lib/format';
import { CREDIT_NOTE_FEATURES, CREDIT_NOTE_STATUSES, creditNotesService, SETTLEMENT_LABELS } from '@/lib/services/creditNotes';

/** Hand-written notes are mock only: the API issues one per successful refund. */
const manual = CREDIT_NOTE_FEATURES.manual;

const columns = [
  { key: 'number', header: 'Credit note', primary: true, cell: (c) => <span className="font-mono text-meta">{c.number}</span> },
  { key: 'invoice', header: 'Original invoice', mobile: 'subtitle', cell: (c) => <span className="font-mono text-meta">{c.invoiceNumber}</span> },
  { key: 'customer', header: 'Customer / Trade', cell: (c) => <CustomerCell customer={c.customer} /> },
  { key: 'issued', header: 'Issued', cell: (c) => (c.issuedAt ? date(c.issuedAt) : '—') },
  { key: 'settlement', header: 'Settlement', cell: (c) => SETTLEMENT_LABELS[c.settlement] },
  { key: 'net', header: 'Net', align: 'right', cell: (c) => money(c.subtotalExVat) },
  { key: 'vat', header: 'VAT', align: 'right', cell: (c) => money(c.vatAmount) },
  { key: 'gross', header: 'Gross credit', align: 'right', mobile: 'end', cell: (c) => money(c.totalIncVat) },
  { key: 'status', header: 'Status', mobile: 'end', cell: (c) => <StatusBadge status={c.status} /> },
];

const exportGroups = [
  { id: 'ref', label: 'Credit note and dates', required: true, columns: [{ label: 'Credit note', value: (c) => c.number }, { label: 'Issued', value: (c) => c.issuedAt }] },
  { id: 'links', label: 'Invoice, order and refund', columns: [{ label: 'Invoice', value: (c) => c.invoiceNumber }, { label: 'Order', value: (c) => c.orderNumber }, { label: 'Refund', value: (c) => c.refundNumber }] },
  { id: 'vat', label: 'Net, VAT and gross', columns: [{ label: 'Net', value: (c) => c.subtotalExVat }, { label: 'VAT', value: (c) => c.vatAmount }, { label: 'Gross', value: (c) => c.totalIncVat }] },
];

const CARDS = [
  manual
    ? { id: 'issued', label: 'Credit notes issued', value: (d) => d.issued, format: formatMoney, caption: (d) => `${d.issuedCount} UK VAT credit notes` }
    : { id: 'issued', label: 'Credit notes issued', value: (d) => d.issuedCount, caption: (d) => `${d.recent} in the last 30 days` },
  { id: 'vat', label: 'VAT credited', value: (d) => d.vat, format: formatMoney, caption: () => 'Reduces output VAT' },
  { id: 'applied', label: 'Applied to balance', value: (d) => d.applied, format: formatMoney, caption: () => 'Offset against Trade accounts' },
  { id: 'refunded', label: 'Refunded to payment', value: (d) => d.refunded, format: formatMoney, caption: () => 'Card or bank refund' },
];

/** All credit notes, design 167. */
export function CreditNotesView() {
  const { can } = useAuth();
  return (
    <ListScreen
      id="credit-notes"
      eyebrow="Financial operations"
      title="All credit notes"
      description={
        manual
          ? 'UK VAT credit notes against issued invoices. Each invoice line can be credited once; duplicates are blocked.'
          : 'UK VAT credit notes, issued automatically when a refund of an invoiced order succeeds.'
      }
      actions={
        <>
          {manual ? (
            <ExportButton noun="credit notes" fileName="bbew-credit-notes.csv" load={() => creditNotesService.list()} groups={exportGroups} />
          ) : (
            can(PERMISSIONS.INVOICES_EXPORT) && <PeriodExportButton noun="credit notes" fileName="bbew-credit-notes.csv" download={creditNotesService.exportCsv} />
          )}
          {manual ? (
            <Button icon={Plus} href="/credit-notes/new">
              Issue credit note
            </Button>
          ) : (
            can(PERMISSIONS.REFUNDS_CREATE) && (
              <Button icon={RotateCcw} href="/refunds/new">
                Refund an order
              </Button>
            )
          )}
        </>
      }
      kpis={{ label: 'Credit note summary', cards: CARDS, load: creditNotesService.summary }}
      tabs={manual ? CREDIT_NOTE_STATUSES.map((s) => ({ value: s, label: s.charAt(0) + s.slice(1).toLowerCase() })) : undefined}
      tabLabel="Credit note status"
      load={creditNotesService.list}
      counts={creditNotesService.counts}
      searchPlaceholder={manual ? 'Search credit note, invoice, order, refund or customer…' : 'Search credit note, order or customer…'}
      columns={columns}
      rowHref={(c) => `/credit-notes/view?id=${c.id}`}
      caption="Credit notes"
    />
  );
}
