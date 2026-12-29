import { DocumentSheet } from '@/components/screens/DocumentSheet';
import { formatDate, formatMoney } from '@/lib/format';

/** The VAT invoice as the customer receives it (design 156). */
export function InvoiceDocument({ invoice: i }) {
  return (
    <DocumentSheet
      seller={i.seller}
      kind={i.status === 'DRAFT' ? 'Draft VAT invoice' : 'VAT invoice'}
      number={i.number}
      party={{ heading: 'Invoice to', lines: i.partyLines ?? [i.customer.company ?? i.customer.name, i.customer.company ? i.customer.name : null, i.customer.email, i.customer.code] }}
      meta={[
        { label: 'Invoice date', value: formatDate(i.issuedAt) },
        { label: 'Tax point', value: formatDate(i.taxPointAt ?? i.issuedAt) },
        ...(i.dueAt ? [{ label: 'Due date', value: formatDate(i.dueAt) }] : []),
        { label: 'Terms', value: i.terms },
        ...(i.orderNumber ? [{ label: 'Order', value: `#${i.orderNumber}` }] : []),
        ...(i.poReference ? [{ label: 'Your PO', value: i.poReference }] : []),
      ]}
      lines={i.lines.map((l) => ({ key: l.lineNumber ?? l.productId, name: l.name, sku: l.sku, imageUrl: l.imageUrl, quantity: l.quantity, unitPriceExVat: l.unitPriceExVat, lineTotalExVat: l.lineTotalExVat }))}
      totals={[
        { label: 'Subtotal ex VAT', value: formatMoney(i.subtotalExVat) },
        ...(i.discountExVat && i.discountExVat !== '0.00' ? [{ label: 'Discount', value: `−${formatMoney(i.discountExVat)}` }] : []),
        ...(i.deliveryExVat && i.deliveryExVat !== '0.00' ? [{ label: 'Delivery ex VAT', value: formatMoney(i.deliveryExVat) }] : []),
        ...(i.vatRows ? i.vatRows.map((v) => ({ label: `VAT at ${v.percent}% on ${formatMoney(v.net)}`, value: formatMoney(v.vat) })) : [{ label: 'VAT at 20%', value: formatMoney(i.vatAmount) }]),
        { label: 'Total inc VAT', value: formatMoney(i.totalIncVat), emphasis: true },
        ...(i.amountPaid !== '0.00' ? [{ label: 'Paid', value: `−${formatMoney(i.amountPaid)}` }, { label: 'Balance due', value: formatMoney(i.balance), emphasis: true }] : []),
      ]}
      note={i.status === 'PAID' ? 'Paid in full. Thank you.' : 'Pay by BACS quoting the invoice number. Bank details come from Settings → Business information.'}
    />
  );
}
