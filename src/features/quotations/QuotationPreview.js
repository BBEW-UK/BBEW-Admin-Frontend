'use client';

import { Printer, Send } from 'lucide-react';
import { useLayoutEffect, useState } from 'react';

import { COMPANY, DocumentSheet } from '@/components/screens/DocumentSheet';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { TextArea, TextField } from '@/components/ui/Field';
import { IS_MOCK } from '@/lib/config';
import { errorMessage } from '@/lib/api/errors';
import { formatDate, formatMoney } from '@/lib/format';

/** The quotation as the customer receives it (design 158). */
export function QuotationDocument({ quotation: q }) {
  return (
    <DocumentSheet
      kind="Quotation"
      number={`${q.number} · v${q.version}`}
      party={{ heading: 'Prepared for', lines: [q.customer.company ?? q.customer.name, q.customer.company ? q.customer.name : null, q.customer.email, q.projectName && `Project: ${q.projectName}`].filter(Boolean) }}
      meta={[
        { label: 'Date', value: formatDate(q.createdAt ?? q.validUntil) },
        { label: 'Valid until', value: q.validUntil ? formatDate(q.validUntil) : '30 days from sending' },
        { label: 'Currency', value: 'GBP (£)' },
      ]}
      lines={q.lines.map((l) => ({ key: l.lineNumber ?? l.productId, name: l.discountPercent ? `${l.name} (−${l.discountPercent}%)` : l.name, sku: l.sku, imageUrl: l.imageUrl, quantity: l.quantity, unitPriceExVat: l.unitPriceExVat, lineTotalExVat: l.lineTotalExVat }))}
      totals={[
        { label: 'Subtotal ex VAT', value: formatMoney(q.subtotalExVat) },
        ...(q.discountExVat ? [{ label: 'Discounts', value: `−${formatMoney(q.discountExVat)}` }] : []),
        { label: 'Delivery ex VAT', value: formatMoney(q.deliveryExVat) },
        { label: 'UK VAT', value: formatMoney(q.vatAmount) },
        { label: 'Total inc VAT', value: formatMoney(q.totalIncVat), emphasis: true },
      ]}
      note={`Prices are for this quotation only and do not change catalogue or account prices. Stock is not reserved until an order is placed.${IS_MOCK ? ` ${COMPANY.email}` : ''}`}
    />
  );
}

/**
 * PDF preview, with an optional send form (design 158).
 * @param {{ open: boolean, onClose: () => void, quotation: any, onSend?: (input: { to: string, message: string }) => Promise<unknown> }} props
 */
export function QuotationPreviewDialog({ open, onClose, quotation: q, onSend }) {
  const [to, setTo] = useState(q.customer.email ?? '');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useLayoutEffect(() => () => setError(null), []);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="drawer-lg"
      title={`Quotation preview · ${q.number}`}
      description={onSend ? 'Check the document, then email it to the customer.' : 'This is the document the customer will receive.'}
      footer={
        <>
          <Button variant="secondary" icon={Printer} onClick={() => window.print()}>
            Print or save PDF
          </Button>
          {onSend && (
            <Button
              icon={Send}
              loading={busy}
              disabled={!/^\S+@\S+\.\S+$/.test(to)}
              onClick={async () => {
                setBusy(true);
                setError(null);
                try {
                  await onSend({ to, message });
                  onClose();
                } catch (e) {
                  setError(errorMessage(e));
                } finally {
                  setBusy(false);
                }
              }}
            >
              Send quote
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {onSend && (
          <div className="grid gap-3">
            <TextField label="Send to" type="email" value={to} onChange={(e) => setTo(e.target.value)} />
            <TextArea label="Message (optional)" rows={3} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Please find our quotation attached…" />
            {error && (
              <p role="alert" className="text-body text-danger">
                {error}
              </p>
            )}
          </div>
        )}
        <QuotationDocument quotation={q} />
      </div>
    </Dialog>
  );
}
