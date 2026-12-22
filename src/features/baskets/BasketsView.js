'use client';

import { Mail } from 'lucide-react';
import { useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { CustomerCell, CustomerTypeBadge, customerTypeOptions, dateTime, money } from '@/components/screens/cells';
import { ExportButton } from '@/components/screens/ExportDialog';
import { ListScreen } from '@/components/screens/ListScreen';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Stacked } from '@/components/ui/DataTable';
import { formatInteger, formatMoney, formatPercent } from '@/lib/format';
import { ABANDONED_AFTER_HOURS, basketsService } from '@/lib/services/baskets';

export const basketColumns = [
  { key: 'ref', header: 'Basket', primary: true, cell: (b) => b.reference },
  { key: 'customer', header: 'Customer / session', mobile: 'subtitle', cell: (b) => <CustomerCell customer={b.customer} /> },
  { key: 'type', header: 'Type', cell: (b) => <CustomerTypeBadge type={b.customer.type} /> },
  {
    key: 'products',
    header: 'Products',
    cell: (b) =>
      b.lines ? (
        <Stacked main={b.lines[0]?.name} detail={b.lines.length > 1 ? `+ ${b.lines.length - 1} more · ${formatInteger(b.itemCount)} units` : `${formatInteger(b.itemCount)} units`} />
      ) : (
        <Stacked main={`${formatInteger(b.lineCount)} ${b.lineCount === 1 ? 'product' : 'products'}`} detail={`${formatInteger(b.itemCount)} units${b.couponCode ? ` · coupon ${b.couponCode}` : ''}`} />
      ),
    className: 'max-w-56',
  },
  { key: 'value', header: 'Value inc VAT', align: 'right', mobile: 'end', cell: (b) => (b.totalIncVat ? money(b.totalIncVat) : <span className="text-subtle">—</span>) },
  { key: 'last', header: 'Last activity', cell: (b) => dateTime(b.lastActivityAt) },
  { key: 'recovery', header: 'Reminder', cell: (b) => (b.recoveryEmailSentAt ? <span className="text-caption">Sent</span> : <span className="text-caption text-subtle">—</span>) },
  { key: 'status', header: 'Status', mobile: 'end', cell: (b) => <StatusBadge status={b.status} /> },
];

const exportGroups = [
  { id: 'ref', label: 'Basket and dates', required: true, columns: [{ label: 'Basket', value: (b) => b.reference }, { label: 'Created', value: (b) => b.createdAt }, { label: 'Last activity', value: (b) => b.lastActivityAt }] },
  { id: 'customer', label: 'Customer', columns: [{ label: 'Customer', value: (b) => b.customer.name }, { label: 'Email', value: (b) => b.customer.email }, { label: 'Type', value: (b) => b.customer.type }] },
  { id: 'value', label: 'Value', columns: [{ label: 'Items', value: (b) => b.itemCount }, { label: 'Total inc VAT', value: (b) => b.totalIncVat }] },
  { id: 'status', label: 'Status and recovery', columns: [{ label: 'Status', value: (b) => b.status }, { label: 'Reminder sent', value: (b) => b.recoveryEmailSentAt }] },
];

/**
 * Baskets, designs 102–106; with `customerType="GUEST"` the guest baskets screen (design 60).
 * Basket values are indicative and never counted as revenue.
 */
export function BasketsView({ customerType } = {}) {
  const { toast } = useToast();
  const guest = customerType === 'GUEST';
  const base = guest ? '/guest-baskets' : '/baskets';
  const filters = (f) => ({ 'customer.type': guest ? 'GUEST' : f.customerType });
  const [reloadKey, setReloadKey] = useState(0);

  const cards = [
    { id: 'total', label: 'Total baskets', tone: 'accent', value: (d) => d.total, caption: () => 'All tracked baskets', href: base },
    { id: 'active', label: 'Active baskets', value: (d) => d.active, caption: () => 'Open and editable', href: `${base}?tab=ACTIVE` },
    { id: 'abandoned', label: 'Abandoned baskets', value: (d) => d.abandoned, caption: () => `No activity for ${ABANDONED_AFTER_HOURS} hours or more`, href: `${base}?tab=ABANDONED` },
    { id: 'converted', label: 'Recovered baskets', value: (d) => d.converted, caption: (d) => `${formatPercent(d.converted, d.converted + d.abandoned)} recovery rate`, href: `${base}?tab=CONVERTED` },
    ...(guest
      ? [{ id: 'identifiable', label: 'Identifiable', value: (d) => d.identifiable, caption: () => 'Email captured at checkout' }]
      : [
          { id: 'regular', label: 'Regular customer', value: (d) => d.regular, caption: (d) => `${formatPercent(d.regular, d.total)} of total`, href: '/baskets?tab=REGULAR' },
          { id: 'trade', label: 'Trade account', value: (d) => d.trade, caption: (d) => `${formatPercent(d.trade, d.total)} of total`, href: '/baskets?tab=TRADE' },
          { id: 'guest', label: 'Guest baskets', value: (d) => d.guest, caption: () => 'Guest checkout sessions', href: '/guest-baskets' },
        ]),
    { id: 'openValue', label: 'Open basket value', tone: 'signature', value: (d) => d.activeValue, format: formatMoney, caption: () => 'Inc VAT · indicative' },
    { id: 'abandonedValue', label: 'Abandoned basket value', value: (d) => d.abandonedValue, format: formatMoney, caption: () => 'Inc VAT' },
    { id: 'recoveredValue', label: 'Recovered value', value: (d) => d.recoveredValue, format: formatMoney, caption: () => 'Converted to orders' },
  ];

  return (
    <ListScreen
      id={guest ? 'guest-baskets' : 'baskets'}
      eyebrow={guest ? 'Guest checkout sessions' : 'Basket management'}
      title={guest ? 'Guest baskets' : 'Basket management'}
      description={
        guest
          ? 'Guest checkout baskets, abandoned purchasing activity and recovered orders.'
          : 'Customer shopping baskets: manage products and pricing, recover abandoned baskets and start a quotation or order. Basket values are indicative and not counted as revenue.'
      }
      actions={<ExportButton noun="baskets" fileName={`bbew-${guest ? 'guest-' : ''}baskets.csv`} load={() => basketsService.list({ filters: filters({}) })} groups={exportGroups} />}
      kpis={{ label: 'Basket summary', cards, load: () => basketsService.summary({ customerType }), initialCount: 4 }}
      tabs={[
        { value: 'ACTIVE', label: 'Active' },
        { value: 'ABANDONED', label: 'Abandoned' },
        { value: 'CONVERTED', label: 'Recovered' },
        { value: 'EXPIRED', label: 'Expired' },
        ...(guest ? [] : [{ value: 'REGULAR', label: 'Regular customers' }, { value: 'TRADE', label: 'Trade accounts' }]),
      ]}
      tabLabel="Basket state"
      load={({ tab, q, filters: f }) => basketsService.list({ tab, q, filters: filters(f) })}
      counts={({ q, filters: f }) => basketsService.counts({ q, filters: filters(f) })}
      searchPlaceholder="Search basket, customer, company or SKU…"
      filters={guest ? [] : [{ key: 'customerType', label: 'Customer type', options: customerTypeOptions }]}
      columns={basketColumns}
      rowHref={(b) => `/baskets/view?id=${b.id}`}
      caption="Baskets"
      reloadKey={reloadKey}
      bulkActions={(rows, clear) => {
        const eligible = rows.filter((b) => b.status === 'ABANDONED' && b.customer.email);
        return (
          <Button
            size="sm"
            icon={Mail}
            disabled={eligible.length === 0}
            onClick={async () => {
              await Promise.all(eligible.map((b) => basketsService.sendRecovery(b.id)));
              toast({ title: `${eligible.length} recovery reminders sent`, description: 'Customers who opted out of emails are skipped. A reminder is not a recovered sale.', tone: 'success' });
              clear();
              setReloadKey((k) => k + 1);
            }}
          >
            Send {eligible.length} recovery reminders
          </Button>
        );
      }}
    />
  );
}
