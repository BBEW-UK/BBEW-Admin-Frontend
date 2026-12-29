'use client';

import { CheckCircle2, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Panel } from '@/components/ui/Panel';
import { ErrorState, Skeleton } from '@/components/ui/States';
import { Tabs } from '@/components/ui/Tabs';
import { errorMessage } from '@/lib/api/errors';
import { useAuth } from '@/lib/auth/AuthProvider';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { formatDateTime, formatInteger, formatMoney, formatMoneyShort } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { paymentsService, PROVIDER_LABELS } from '@/lib/services/payments';

const PERIODS = [
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
];

/**
 * Reconciliation report and what needs staff attention (docs/api/payments.md). No Stitch
 * design covers it: it uses the panels and table of the finance screens.
 * @param {{ reloadKey: number, onOpenPayment: (id: string) => void }} props
 */
export function ReconciliationPanels({ reloadKey, onOpenPayment }) {
  const [days, setDays] = useState('30');
  const report = useResource(() => paymentsService.reconciliation(Number(days)), [days, reloadKey]);
  const events = useResource(() => paymentsService.failedEvents(), [reloadKey]);

  if (report.error) return <ErrorState error={report.error} onRetry={report.reload} className="mb-5" />;

  return (
    <div className="mb-5 grid grid-cols-1 items-start gap-4 lg:mb-6 lg:grid-cols-3">
      <Panel
        title="Reconciliation"
        description="Totals per provider, to check against their statements"
        className="lg:col-span-2"
        flush
        actions={<Tabs tabs={PERIODS} value={days} onChange={setDays} ariaLabel="Period" idBase="reconciliation" />}
      >
        {report.data ? <ProviderTable providers={report.data.providers} /> : <Skeleton className="m-4 h-28" />}
      </Panel>
      <Panel title="Needs attention">
        {report.data ? (
          <Attention
            attention={report.data.attention}
            events={events.data ?? []}
            onOpenPayment={onOpenPayment}
            onEventRetried={() => {
              events.reload();
              report.reload();
            }}
          />
        ) : (
          <Skeleton className="h-28" />
        )}
      </Panel>
    </div>
  );
}

function ProviderTable({ providers }) {
  if (providers.length === 0) return <p className="p-4 text-caption text-muted sm:px-5">No payments in this period.</p>;
  const cell = 'px-3 py-3 text-right tabular-nums';
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[38rem] text-body">
        <caption className="sr-only">Totals per payment provider</caption>
        <thead>
          <tr className="border-b border-border text-left text-meta text-muted">
            <th scope="col" className="px-4 py-2.5 font-semibold sm:px-5">Provider</th>
            <th scope="col" className="px-3 py-2.5 text-right font-semibold">Received</th>
            <th scope="col" className="px-3 py-2.5 text-right font-semibold">Refunded</th>
            <th scope="col" className="px-3 py-2.5 text-right font-semibold">Refunds pending</th>
            <th scope="col" className="px-4 py-2.5 text-right font-semibold sm:px-5">Net</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {providers.map((p) => (
            <tr key={p.provider}>
              <th scope="row" className="px-4 py-3 text-left font-semibold sm:px-5">{PROVIDER_LABELS[p.provider] ?? p.provider}</th>
              <td className={cell}><Amount bucket={p.received} /></td>
              <td className={cell}><Amount bucket={p.refunded} /></td>
              <td className={cell}><Amount bucket={p.refundsPending} /></td>
              <td title={formatMoney(p.net)} className="px-4 py-3 text-right font-semibold tabular-nums sm:px-5">{formatMoneyShort(p.net)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Amount({ bucket }) {
  return (
    <>
      <span title={formatMoney(bucket.amount)}>{formatMoneyShort(bucket.amount)}</span>
      <span className="block text-meta text-muted">{formatInteger(bucket.count)}</span>
    </>
  );
}

function Attention({ attention: a, events, onOpenPayment, onEventRetried }) {
  const nothing = a.heldPayments.length + a.paidOrdersWithoutInvoice.length + a.cancelledPaidOrders.length + events.length === 0;
  if (nothing) {
    return (
      <p className="flex items-center gap-2 text-body text-muted">
        <CheckCircle2 aria-hidden className="size-4 shrink-0 text-success" />
        {a.unprocessedEvents > 0 ? `${formatInteger(a.unprocessedEvents)} provider events are still being processed.` : 'Nothing to check.'}
      </p>
    );
  }
  return (
    <ul className="flex flex-col divide-y divide-border">
      {a.heldPayments.map((p) => (
        <li key={p.paymentId}>
          <button type="button" onClick={() => onOpenPayment(p.paymentId)} className="flex min-h-11 w-full flex-wrap items-center justify-between gap-2 py-2.5 text-left text-body hover:underline">
            <span className="min-w-0">
              #{p.orderReference} · {formatMoney(p.amount)} held
            </span>
            <StatusBadge status={p.status} />
          </button>
        </li>
      ))}
      {a.cancelledPaidOrders.map((o) => (
        <AttentionLink key={o.orderId} href={`/refunds/new?order=${o.orderId}`} text={`#${o.orderReference} · ${formatMoney(o.totalGross)}`} note="Cancelled after payment: refund it" />
      ))}
      {a.paidOrdersWithoutInvoice.map((o) => (
        <AttentionLink key={o.orderId} href={`/orders/view?id=${o.orderId}`} text={`#${o.orderReference} · ${formatMoney(o.totalGross)}`} note="Paid, but has no invoice" />
      ))}
      {events.map((e) => (
        <FailedEvent key={e.id} event={e} onRetried={onEventRetried} />
      ))}
    </ul>
  );
}

function AttentionLink({ href, text, note }) {
  return (
    <li>
      <Link href={href} className="block min-h-11 py-2.5 text-body hover:underline">
        {text}
        <span className="block text-meta text-muted">{note}</span>
      </Link>
    </li>
  );
}

function FailedEvent({ event: e, onRetried }) {
  const { toast } = useToast();
  const { can } = useAuth();
  const [busy, setBusy] = useState(false);
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-2.5">
      <div className="min-w-0 flex-1 basis-40 text-body">
        <p className="break-words">
          {PROVIDER_LABELS[e.provider] ?? e.provider} event failed: {e.type}
        </p>
        <p className="text-meta break-words text-muted">
          {[formatDateTime(e.receivedAt), e.lastError].filter(Boolean).join(' · ')}
        </p>
      </div>
      {can(PERMISSIONS.PAYMENTS_EDIT) && (
        <Button
          variant="secondary"
          size="sm"
          icon={RefreshCw}
          loading={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const next = await paymentsService.retryEvent(e.id);
              toast(next.processedAt ? { title: 'Event processed', tone: 'success' } : { title: 'The event failed again', description: next.lastError, tone: 'warning' });
              onRetried();
            } catch (error) {
              toast({ title: 'Could not retry the event', description: errorMessage(error), tone: 'danger' });
            } finally {
              setBusy(false);
            }
          }}
        >
          Retry
        </Button>
      )}
    </li>
  );
}
