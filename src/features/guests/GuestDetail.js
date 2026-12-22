'use client';

import { Ban, Pencil, ShoppingCart } from 'lucide-react';
import { useState } from 'react';

import { ActionDialog, useDialogs } from '@/components/screens/ActionDialog';
import { date, dateTime, money } from '@/components/screens/cells';
import { RecordColumns, RecordHeader, RecordLoader } from '@/components/screens/RecordScreen';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { DataTable, Stacked } from '@/components/ui/DataTable';
import { KpiGrid } from '@/components/ui/KpiCards';
import { DefinitionList, MetaLine, Panel } from '@/components/ui/Panel';
import { Tabs } from '@/components/ui/Tabs';
import { formatDate, formatInteger, formatMoney } from '@/lib/format';
import { guestsService } from '@/lib/services/guests';

import { orderColumns } from '../orders/OrdersView';

const CARDS = [
  { id: 'orders', label: 'Total orders', tone: 'accent', value: (d) => d.orderCount },
  { id: 'active', label: 'Active orders', value: (d) => d.activeOrders },
  { id: 'delivered', label: 'Completed', value: (d) => d.delivered },
  { id: 'cancelled', label: 'Cancelled', value: (d) => d.cancelled },
  { id: 'returned', label: 'With a return', value: (d) => d.returned },
  { id: 'collected', label: 'Collected', value: (d) => d.collected, format: formatMoney },
  { id: 'refunded', label: 'Refunded', value: (d) => d.refunded, format: formatMoney },
  { id: 'net', label: 'Net spending', tone: 'signature', value: (d) => d.netSpending, format: formatMoney },
];

const TABS = [
  { value: 'orders', label: 'Order history' },
  { value: 'baskets', label: 'Baskets' },
  { value: 'payments', label: 'Payments and invoices' },
];

/** Guest details, design 52. */
export function GuestDetail() {
  return (
    <RecordLoader get={guestsService.get} backHref="/guests" backLabel="Back to guests" noun="Guest">
      {(guest, resource) => <GuestRecord guest={guest} reload={resource.reload} />}
    </RecordLoader>
  );
}

function GuestRecord({ guest: g, reload }) {
  const [tab, setTab] = useState('orders');
  const dialogs = useDialogs();
  const latest = g.orders[0];
  const products = Object.values(
    g.orders.flatMap((o) => o.lines).reduce((acc, l) => {
      acc[l.sku] = acc[l.sku] ? { ...acc[l.sku], orders: acc[l.sku].orders + 1, quantity: acc[l.sku].quantity + l.quantity } : { sku: l.sku, name: l.name, orders: 1, quantity: l.quantity };
      return acc;
    }, {}),
  )
    .sort((a, b) => b.orders - a.orders)
    .slice(0, 4);

  return (
    <>
      <RecordHeader
        backHref="/guests"
        backLabel="Back to guests"
        eyebrow="Guest checkout"
        title={g.name}
        badges={
          <>
            <StatusBadge status={g.status} />
            <Badge tone={g.repeat ? 'info' : 'neutral'}>{g.repeat ? 'Repeat guest' : 'New guest'}</Badge>
            {g.convertedAccountCode && <Badge tone="success">Account {g.convertedAccountCode}</Badge>}
          </>
        }
        meta={
          <MetaLine
            items={[g.code, g.email, `${g.address.city}, United Kingdom`, g.firstPurchaseAt && `First purchase ${formatDate(g.firstPurchaseAt)}`, g.lastPurchaseAt && `Last purchase ${formatDate(g.lastPurchaseAt)}`]}
          />
        }
        actions={
          <>
            <Button variant="secondary" icon={ShoppingCart} href={`/guest-orders`}>
              Guest orders
            </Button>
            {g.status !== 'BLOCKED' && (
              <Button variant="ghost" icon={Ban} onClick={() => dialogs.open('block')}>
                Block checkout
              </Button>
            )}
            <Button icon={Pencil} href={`/guests/edit?id=${g.id}`}>
              Edit information
            </Button>
          </>
        }
      />
      <KpiGrid label="Guest figures" cards={CARDS} data={g} initialCount={4} className="mb-5" />

      <RecordColumns
        main={
          <>
            <Tabs tabs={TABS} value={tab} onChange={setTab} variant="underline" ariaLabel="Guest records" idBase="guest-detail" />
            {tab === 'orders' && (
              <DataTable
                columns={orderColumns.filter((c) => !['customer', 'type', 'invoice'].includes(c.key))}
                rows={g.orders}
                rowHref={(o) => `/orders/view?id=${o.id}`}
                caption="Guest orders"
                minWidth="48rem"
                empty={{ title: 'No orders yet' }}
              />
            )}
            {tab === 'baskets' && (
              <DataTable
                columns={[
                  { key: 'ref', header: 'Basket', primary: true, cell: (b) => b.reference },
                  { key: 'items', header: 'Items', align: 'right', cell: (b) => formatInteger(b.itemCount) },
                  { key: 'total', header: 'Total inc VAT', align: 'right', mobile: 'end', cell: (b) => money(b.totalIncVat) },
                  { key: 'last', header: 'Last activity', mobile: 'subtitle', cell: (b) => dateTime(b.lastActivityAt) },
                  { key: 'status', header: 'Status', mobile: 'end', cell: (b) => <StatusBadge status={b.status} /> },
                ]}
                rows={g.baskets}
                rowHref={(b) => `/baskets/view?id=${b.id}`}
                caption="Guest baskets"
                minWidth="40rem"
                empty={{ title: 'No baskets', description: 'This guest has no saved checkout sessions.' }}
              />
            )}
            {tab === 'payments' && (
              <DataTable
                columns={[
                  { key: 'ref', header: 'Reference', primary: true, cell: (p) => <span className="font-mono text-meta">{p.reference}</span> },
                  { key: 'order', header: 'Order / invoice', mobile: 'subtitle', cell: (p) => <Stacked main={`#${p.orderNumber}`} detail={p.invoiceNumber ?? 'No invoice'} /> },
                  { key: 'date', header: 'Date', cell: (p) => date(p.createdAt) },
                  { key: 'amount', header: 'Amount', align: 'right', mobile: 'end', cell: (p) => money(p.amount) },
                  { key: 'status', header: 'Status', mobile: 'end', cell: (p) => <StatusBadge status={p.status} /> },
                ]}
                rows={g.payments}
                rowHref={(p) => `/payments/receipt?id=${p.id}`}
                caption="Guest payments"
                minWidth="40rem"
                empty={{ title: 'No payments' }}
              />
            )}
          </>
        }
        side={
          <>
            <Panel
              title="Contact information"
              actions={
                <Button variant="ghost" size="sm" icon={Pencil} href={`/guests/edit?id=${g.id}`}>
                  Edit
                </Button>
              }
            >
              <DefinitionList
                columns={1}
                items={[
                  { label: 'Name', value: `${g.name} (unregistered guest)` },
                  { label: 'Email', value: g.email },
                  { label: 'Phone', value: g.phone },
                  { label: 'Marketing emails', value: g.marketingConsent ? 'Consented' : 'No consent' },
                ]}
              />
            </Panel>
            <Panel title="Latest delivery address" description={latest ? `#${latest.orderNumber}` : undefined}>
              <p className="text-body text-fg">{g.name}</p>
              <p className="text-caption text-muted">{[g.address.line1, g.address.city, g.address.postcode, 'United Kingdom'].filter(Boolean).join(', ')}</p>
            </Panel>
            <Panel title="Frequently purchased products">
              {products.length === 0 ? (
                <p className="text-caption text-muted">No purchases yet.</p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {products.map((p) => (
                    <li key={p.sku}>
                      <p className="text-body text-fg">{p.name}</p>
                      <p className="text-meta text-muted">
                        <span className="font-mono">{p.sku}</span> · {p.orders} order{p.orders === 1 ? '' : 's'} · {formatInteger(p.quantity)} units
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </>
        }
      />

      <ActionDialog
        open={dialogs.is('block')}
        onClose={dialogs.close}
        title={`Block guest checkout · ${g.code}`}
        description="Blocks new guest checkouts with this email address. Existing orders are not changed."
        confirmLabel="Block guest"
        tone="danger"
        reasons={['Suspected fraud', 'Repeated failed payments', 'Abusive behaviour', 'Customer request']}
        noteLabel="Note (optional)"
        onConfirm={async ({ reason, note }) => {
          await guestsService.block(g.id, [reason, note].filter(Boolean).join(' · '));
          reload();
        }}
        successMessage="Guest blocked"
      />
    </>
  );
}
