'use client';

import { ArrowLeft, Printer } from 'lucide-react';

import { DocumentSheet } from '@/components/screens/DocumentSheet';
import { RecordHeader, RecordLoader } from '@/components/screens/RecordScreen';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/States';
import { formatDate, formatDateTime, formatInteger, formatMoney } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { invoicesService } from '@/lib/services/invoices';
import { ordersService } from '@/lib/services/orders';
import { PAYMENT_FEATURES, PAYMENT_METHOD_LABELS, paymentsService } from '@/lib/services/payments';

/** Where the order goes: the collection point (live orders have it) or the delivery address. */
function deliveryLines(o) {
  const point = o.delivery.collectionPoint;
  if (point) return [point.name, point.addressLine1, [point.townCity, point.postcode].filter(Boolean).join(' ')];
  const a = o.delivery.address;
  return a ? [a.name, a.line1, [a.town, a.postcode].filter(Boolean).join(' ')] : ['—'];
}

/** Payment receipt and order confirmation, design 171. */
export function PaymentReceipt() {
  return (
    <RecordLoader get={paymentsService.get} backHref="/payments" backLabel="All payments" noun="Payment">
      {(p) => <Receipt payment={p} />}
    </RecordLoader>
  );
}

function Receipt({ payment: p }) {
  const order = useResource(() => ordersService.get(p.orderId), [p.orderId]);
  const o = order.data;
  const customer = p.customer ?? o?.customer;
  // The receipt names the seller as stored on the invoice (staff without invoice access see just the name).
  const invoiceId = o?.documents.invoice?.id;
  const invoice = useResource(() => (invoiceId ? invoicesService.get(invoiceId).catch(() => null) : Promise.resolve(null)), [invoiceId]);
  const seller = invoice.data?.seller;
  const invoiceNumber = p.invoiceNumber ?? o?.invoiceNumber;
  const units = o ? o.lines.reduce((n, l) => n + l.quantity, 0) : 0;

  return (
    <>
      <RecordHeader
        backHref={`/orders/view?id=${p.orderId}`}
        backLabel="Back to order"
        eyebrow="Payments · Official documents"
        title="Payment receipt and order confirmation"
        badges={<StatusBadge status={PAYMENT_FEATURES.verification ? p.verification : p.status} />}
        actions={
          <>
            <Button variant="secondary" icon={ArrowLeft} href="/payments">
              All payments
            </Button>
            <Button icon={Printer} onClick={() => window.print()}>
              Print
            </Button>
          </>
        }
      />
      <div className="flex flex-col gap-5">
        <DocumentSheet
          kind="Payment receipt"
          seller={seller}
          number={`RCP-${invoiceNumber?.replace(/^INV-/, '') ?? p.orderNumber}`}
          party={{ heading: 'Received from', lines: customer ? [customer.company ?? customer.name, customer.company && customer.company !== customer.name ? customer.name : null, customer.email] : ['—'] }}
          meta={[
            { label: 'Amount', value: `${formatMoney(p.amount)} GBP` },
            { label: p.provider === 'Stripe' ? 'Payment intent' : 'Reference', value: <span className="font-mono text-meta">{p.reference}</span> },
            { label: 'Method', value: `${PAYMENT_METHOD_LABELS[p.method] ?? p.method}${p.cardLast4 ? ` •••• ${p.cardLast4}` : ''}` },
            { label: 'Settled', value: formatDateTime(p.succeededAt ?? p.createdAt) },
            { label: 'Linked invoice', value: invoiceNumber ?? '—' },
          ]}
          note="Thank you for your payment. This receipt is not a VAT invoice."
        />
        {o ? (
          <DocumentSheet
            kind="Order confirmation"
            seller={seller}
            number={`#${o.orderNumber}`}
            party={{ heading: o.deliveryMethod === 'COLLECTION' ? 'Collect from' : 'Deliver to', lines: deliveryLines(o) }}
            meta={[
              { label: 'Order date', value: formatDate(o.placedAt) },
              { label: 'Delivery', value: o.deliveryMethod === 'COLLECTION' ? 'Trade counter collection' : `${o.delivery.carrier ?? 'Carrier to be confirmed'} · ${o.delivery.service}` },
              { label: 'Items', value: `${formatInteger(units)} units across ${o.lines.length} SKUs` },
            ]}
            lines={o.lines.map((l) => ({ key: l.lineNumber ?? l.productId, name: l.name, sku: l.sku, imageUrl: l.imageUrl, quantity: l.quantity, unitPriceExVat: l.unitPriceExVat, lineTotalExVat: l.lineTotalExVat }))}
            totals={[
              { label: 'Net ex VAT', value: formatMoney(o.netExVat) },
              { label: 'UK VAT', value: formatMoney(o.vatAmount) },
              { label: 'Total paid', value: formatMoney(o.totalIncVat), emphasis: true },
            ]}
          />
        ) : (
          <Skeleton className="mx-auto h-96 w-full max-w-3xl" />
        )}
      </div>
    </>
  );
}
