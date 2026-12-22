'use client';

import { ShoppingBasket, ShoppingCart } from 'lucide-react';

import { date, money, mono, statusOptions } from '@/components/screens/cells';
import { ExportButton } from '@/components/screens/ExportDialog';
import { ListScreen } from '@/components/screens/ListScreen';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { MeterList } from '@/components/ui/Charts';
import { Stacked } from '@/components/ui/DataTable';
import { Panel } from '@/components/ui/Panel';
import { Skeleton } from '@/components/ui/States';
import { formatInteger, formatMoney, formatPercent } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { GUEST_STATUSES, guestsService } from '@/lib/services/guests';

const CARDS = [
  { id: 'total', label: 'Total identified guests', tone: 'accent', value: (d) => d.total, caption: () => 'Guest checkout records', href: '/guests' },
  { id: 'new', label: 'New guests', value: (d) => d.fresh, caption: () => 'One purchase so far', href: '/guests?tab=NEW' },
  { id: 'repeat', label: 'Repeat guests', value: (d) => d.repeat, caption: (d) => `${formatPercent(d.repeat, d.total)} of identified guests`, href: '/guests?tab=REPEAT' },
  { id: 'orders', label: 'Total guest orders', value: (d) => d.orders, caption: () => 'Orders via guest checkout', href: '/guest-orders' },
  { id: 'placed', label: 'Placed orders', value: (d) => d.placed, caption: () => 'Awaiting confirmation', href: '/guest-orders?tab=PLACED' },
  { id: 'confirmed', label: 'Confirmed orders', value: (d) => d.confirmed, caption: () => 'Being fulfilled', href: '/guest-orders?tab=CONFIRMED' },
  { id: 'dispatched', label: 'Dispatched or ready', value: (d) => d.dispatched, caption: () => 'With UK carriers or at the counter' },
  { id: 'completed', label: 'Completed orders', value: (d) => d.completed, caption: () => 'Delivered or collected', href: '/guest-orders?tab=COMPLETED' },
  { id: 'cancelled', label: 'Cancelled orders', value: (d) => d.cancelled, caption: (d) => `${formatPercent(d.cancelled, d.orders)} cancellation rate`, href: '/guest-orders?tab=CANCELLED' },
  { id: 'returned', label: 'Orders with a return', value: (d) => d.returned, caption: () => 'Return inspection queue', href: '/returns' },
  { id: 'baskets', label: 'Guest baskets', value: (d) => d.baskets, caption: () => 'Active and abandoned sessions', href: '/guest-baskets' },
  { id: 'net', label: 'Guest net collected revenue', tone: 'signature', value: (d) => d.netCollected, format: formatMoney, caption: () => 'Inc VAT · collected less refunds' },
];

const columns = [
  { key: 'guest', header: 'Guest', primary: true, cell: (g) => g.name },
  { key: 'code', header: 'Guest ref', mobile: 'subtitle', cell: (g) => mono(g.code) },
  { key: 'contact', header: 'Contact', cell: (g) => <Stacked main={g.email} detail={g.phone} /> },
  { key: 'location', header: 'Location', cell: (g) => <Stacked main={g.address.city} detail={g.address.postcode} /> },
  { key: 'orders', header: 'Orders', align: 'right', cell: (g) => formatInteger(g.orderCount) },
  { key: 'net', header: 'Net spending', align: 'right', mobile: 'end', cell: (g) => money(g.netSpending) },
  { key: 'last', header: 'Last purchase', cell: (g) => (g.lastPurchaseAt ? date(g.lastPurchaseAt) : '—') },
  { key: 'kind', header: 'Guest type', cell: (g) => <Badge tone={g.repeat ? 'info' : 'neutral'}>{g.repeat ? 'Repeat' : 'New'}</Badge> },
  { key: 'status', header: 'Status', mobile: 'end', cell: (g) => <StatusBadge status={g.status} /> },
];

export const guestExportGroups = [
  { id: 'ref', label: 'Guest ref and name', required: true, columns: [{ label: 'Guest ref', value: (g) => g.code }, { label: 'Name', value: (g) => g.name }] },
  { id: 'contact', label: 'Email and phone', columns: [{ label: 'Email', value: (g) => g.email }, { label: 'Phone', value: (g) => g.phone }, { label: 'Marketing consent', value: (g) => (g.marketingConsent ? 'Yes' : 'No') }] },
  { id: 'money', label: 'Net spending (GBP)', columns: [{ label: 'Orders', value: (g) => g.orderCount }, { label: 'Collected', value: (g) => g.collected }, { label: 'Refunded', value: (g) => g.refunded }, { label: 'Net spending', value: (g) => g.netSpending }] },
];

/** Guest management, design 51. */
export function GuestsView() {
  return (
    <ListScreen
      id="guests"
      eyebrow="Commerce management"
      title="Guest management"
      description="Guest customers, purchasing activity, orders, delivery information and checkout history. Guests are never merged on name alone."
      actions={
        <>
          <ExportButton noun="guests" fileName="bbew-guests.csv" load={() => guestsService.list()} groups={guestExportGroups} label="Export guests" />
          <Button variant="secondary" icon={ShoppingBasket} href="/guest-baskets">
            Guest baskets
          </Button>
          <Button variant="secondary" icon={ShoppingCart} href="/guest-orders">
            Guest orders
          </Button>
        </>
      }
      kpis={{ label: 'Guest summary', cards: CARDS, load: guestsService.summary, initialCount: 4 }}
      insights={<GuestInsights />}
      tabs={[
        { value: 'NEW', label: 'New guests' },
        { value: 'REPEAT', label: 'Repeat guests' },
        { value: 'CONVERTED', label: 'Converted to account' },
        { value: 'BLOCKED', label: 'Blocked' },
      ]}
      tabLabel="Guest group"
      load={guestsService.list}
      counts={guestsService.counts}
      searchPlaceholder="Search guest name, GST ref, email, phone or postcode…"
      filters={[{ key: 'status', label: 'Status', options: statusOptions(GUEST_STATUSES) }]}
      columns={columns}
      rowHref={(g) => `/guests/view?id=${g.id}`}
      caption="Guests"
    />
  );
}

function GuestInsights() {
  const summary = useResource(() => guestsService.summary(), []);
  const s = summary.data;
  return (
    <div className="mb-5 grid gap-4 lg:mb-6 lg:grid-cols-2">
      <Panel title="Guest purchasing and revenue" description={s ? `Collected ${formatMoney(s.collected)} · Refunds ${formatMoney(s.refunded)} · Net ${formatMoney(s.netCollected)}` : undefined}>
        {s ? (
          <MeterList
            label="Guest orders by status"
            max={s.orders}
            items={[
              { label: 'Completed', value: s.completed, caption: formatPercent(s.completed, s.orders) },
              { label: 'In progress', value: s.placed + s.confirmed, caption: formatPercent(s.placed + s.confirmed, s.orders) },
              { label: 'Cancelled', value: s.cancelled, caption: formatPercent(s.cancelled, s.orders) },
              { label: 'With a return', value: s.returned, caption: formatPercent(s.returned, s.orders) },
            ]}
          />
        ) : (
          <Skeleton className="h-40" />
        )}
      </Panel>
      <Panel title="New and repeat guests" description="Verified guest identities only">
        {s ? (
          <MeterList
            label="Guests by purchase history"
            max={s.total}
            items={[
              { label: 'First-time guests', value: s.fresh, caption: formatPercent(s.fresh, s.total) },
              { label: 'Repeat guests', value: s.repeat, caption: formatPercent(s.repeat, s.total) },
            ]}
          />
        ) : (
          <Skeleton className="h-28" />
        )}
      </Panel>
    </div>
  );
}
