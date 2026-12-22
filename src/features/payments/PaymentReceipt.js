'use client';

import { ArrowLeft, Printer } from 'lucide-react';

import { COMPANY, DocumentSheet } from '@/components/screens/DocumentSheet';
import { RecordHeader, RecordLoader } from '@/components/screens/RecordScreen';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/States';
import { formatDate, formatDateTime, formatInteger, formatMoney } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { ordersService } from '@/lib/services/orders';
import { PAYMENT_METHOD_LABELS, paymentsService } from '@/lib/services/payments';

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
  const units = o ? o.lines.reduce((n, l) => n + l.quantity, 0) : 0;

  return (
    <>
      <RecordHeader
        backHref={`/orders/view?id=${p.orderId}`}
        backLabel="Back to order"
        eyebrow="Payments · Official documents"
        title="Payment receipt and order confirmation"
        badges={<StatusBadge status={p.verification} />}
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
          kind="Verified payment receipt"
          number={`RCP-${p.invoiceNumber?.slice(4) ?? p.orderNumber}`}
          party={{ heading: 'Received from', lines: [p.customer.company ?? p.customer.name, p.customer.company ? p.customer.name : null, p.customer.email] }}
          meta={[
            { label: 'Amount', value: `${formatMoney(p.amount)} GBP` },
            { label: p.provider === 'Stripe' ? 'Payment intent' : 'Reference', value: <span className="font-mono text-meta">{p.reference}</span> },
            { label: 'Method', value: `${PAYMENT_METHOD_LABELS[p.method] ?? p.method}${p.cardLast4 ? ` •••• ${p.cardLast4}` : ''}` },
            { label: 'Settled', value: formatDateTime(p.createdAt) },
            { label: 'Linked invoice', value: p.invoiceNumber ?? '—' },
          ]}
          note={`Thank you for your payment. Questions: ${COMPANY.email}.`}
        />
        {o ? (
          <DocumentSheet
            kind="Order confirmation"
            number={`#${o.orderNumber}`}
            party={{ heading: o.deliveryMethod === 'COLLECTION' ? 'Collect from' : 'Deliver to', lines: [o.delivery.address.name, o.delivery.address.line1, `${o.delivery.address.city} ${o.delivery.address.postcode}`] }}
            meta={[
              { label: 'Order date', value: formatDate(o.placedAt) },
              { label: 'Delivery', value: o.deliveryMethod === 'COLLECTION' ? 'Trade counter collection' : `${o.delivery.carrier ?? 'Carrier to be confirmed'} · ${o.delivery.service}` },
              { label: 'Items', value: `${formatInteger(units)} units across ${o.lines.length} SKUs` },
            ]}
            lines={o.lines.map((l) => ({ key: l.productId, name: l.name, sku: l.sku, quantity: l.quantity, unitPriceExVat: l.unitPriceExVat, lineTotalExVat: l.lineTotalExVat }))}
            totals={[
              { label: 'Net ex VAT', value: formatMoney(o.netExVat) },
              { label: 'UK VAT (20%)', value: formatMoney(o.vatAmount) },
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
