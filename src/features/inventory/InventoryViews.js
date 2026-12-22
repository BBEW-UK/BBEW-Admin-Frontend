'use client';

import { Bell, CheckCheck, ClipboardList, History, Plus, SlidersHorizontal } from 'lucide-react';
import { useLayoutEffect, useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import { ExportButton } from '@/components/screens/ExportDialog';
import { ListScreen } from '@/components/screens/ListScreen';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ColumnChart, MeterList } from '@/components/ui/Charts';
import { DataTable, Stacked } from '@/components/ui/DataTable';
import { Dialog } from '@/components/ui/Dialog';
import { TextField } from '@/components/ui/Field';
import { KpiGrid } from '@/components/ui/KpiCards';
import { DefinitionList, Panel } from '@/components/ui/Panel';
import { Skeleton } from '@/components/ui/States';
import { formatDate, formatDateTime, formatInteger, humanize } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { inventoryService } from '@/lib/services/inventory';

import { AdjustStockDialog } from './AdjustStockDialog';

const STATUS_LABELS = { IN_STOCK: 'Healthy', LOW_STOCK: 'Low stock', OUT_OF_STOCK: 'Out of stock' };
const signed = (n) => <span className={`tabular-nums ${n > 0 ? 'text-success' : n < 0 ? 'text-danger' : ''}`}>{n > 0 ? `+${formatInteger(n)}` : formatInteger(n)}</span>;

const SUMMARY_CARDS = [
  { id: 'products', label: 'Tracked products', tone: 'accent', value: (d) => d.products, href: '/inventory/stock' },
  { id: 'onHand', label: 'Units on hand', value: (d) => d.onHand, caption: () => 'All are available: nothing is reserved' },
  { id: 'incoming', label: 'Incoming units', value: (d) => d.incoming, caption: () => 'Expected from suppliers; not sellable' },
  { id: 'low', label: 'Low stock products', value: (d) => d.low, caption: () => 'At or below the low-stock level', href: '/inventory/stock?tab=LOW_STOCK' },
  { id: 'out', label: 'Out of stock', value: (d) => d.out, href: '/inventory/stock?tab=OUT_OF_STOCK' },
  { id: 'alerts', label: 'Open alerts', tone: 'signature', value: (d) => d.openAlerts, href: '/inventory/alerts' },
  { id: 'overdue', label: 'Overdue incoming', value: (d) => d.overdueIncoming, caption: () => 'Supplier delivery late', href: '/inventory/alerts?tab=OVERDUE_INCOMING' },
  { id: 'adjustments', label: 'Adjustments (30 days)', value: (d) => d.adjustments30d, href: '/inventory/adjustments' },
];

function InventoryActions({ onAdjust }) {
  return (
    <>
      <Button variant="secondary" icon={Bell} href="/inventory/alerts">
        Alerts
      </Button>
      <Button variant="secondary" icon={History} href="/inventory/movements">
        Movement history
      </Button>
      <Button icon={Plus} onClick={onAdjust}>
        Adjust stock
      </Button>
    </>
  );
}

/** Inventory overview, design 125. */
export function InventoryOverview() {
  const [adjusting, setAdjusting] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const summary = useResource(() => inventoryService.summary(), [reloadKey]);
  const recent = useResource(() => inventoryService.listMovements({}), [reloadKey]);
  useLayoutEffect(() => () => setAdjusting(false), []);
  const s = summary.data;

  return (
    <>
      <PageHeader eyebrow="Catalogue and inventory" title="Inventory overview" description="Stock across warehouses, movements and replenishment. Every change is a movement in the history." actions={<InventoryActions onAdjust={() => setAdjusting(true)} />} />
      <KpiGrid label="Inventory summary" cards={SUMMARY_CARDS} data={s} error={summary.error} onRetry={summary.reload} initialCount={4} className="mb-5" />
      <div className="mb-5 grid gap-4 lg:grid-cols-3">
        <Panel title="Units on hand by category" className="lg:col-span-2">
          {!s ? (
            <Skeleton className="h-52" />
          ) : s.byCategory.length ? (
            <ColumnChart points={s.byCategory} caption="Units on hand by category" />
          ) : (
            <p className="text-caption text-muted">No category breakdown yet: stock totals are shown per warehouse.</p>
          )}
        </Panel>
        <Panel title="Warehouses">
          {s ? <MeterList label="Units by warehouse" max={s.onHand} items={s.warehouses.map((w) => ({ label: `${w.code} · ${w.name}`, value: w.onHand, display: formatInteger(w.onHand) }))} /> : <Skeleton className="h-28" />}
        </Panel>
      </div>
      <Panel
        title="Recent movements"
        flush
        actions={
          <Button variant="ghost" size="sm" href="/inventory/movements">
            View all
          </Button>
        }
      >
        <DataTable columns={movementColumns} rows={recent.data?.slice(0, 8)} loading={recent.loading && !recent.data} error={recent.error} caption="Recent movements" minWidth="52rem" />
      </Panel>
      <AdjustStockDialog open={adjusting} onClose={() => setAdjusting(false)} onDone={() => setReloadKey((k) => k + 1)} />
    </>
  );
}

/** Stock columns, one per warehouse (the API's warehouses are not fixed). */
const stockColumnsFor = (warehouses) => [
  { key: 'product', header: 'Product and SKU', primary: true, cell: (t) => <Stacked main={t.name} detail={t.sku} mono /> },
  { key: 'category', header: 'Category', mobile: 'subtitle', cell: (t) => t.category ?? '—' },
  ...warehouses.map((w) => ({ key: `wh-${w.id}`, header: w.code, align: 'right', cell: (t) => formatInteger(t.warehouses.find((x) => x.warehouseId === w.id)?.onHand ?? 0) })),
  { key: 'onHand', header: 'On hand', align: 'right', mobile: 'end', cell: (t) => formatInteger(t.onHand) },
  { key: 'incoming', header: 'Incoming', align: 'right', cell: (t) => (t.incoming ? <Stacked main={formatInteger(t.incoming)} detail={t.incomingExpectedAt ? formatDate(t.incomingExpectedAt) : undefined} /> : '—') },
  { key: 'level', header: 'Low level', align: 'right', cell: (t) => (t.lowStockLevel ?? '—') },
  { key: 'status', header: 'Status', mobile: 'end', cell: (t) => <StatusBadge status={t.status} label={STATUS_LABELS[t.status]} /> },
];

const stockExport = [
  { id: 'sku', label: 'SKU and name', required: true, columns: [{ label: 'sku', value: (t) => t.sku }, { label: 'name', value: (t) => t.name }] },
  { id: 'qty', label: 'On hand and incoming', columns: [{ label: 'on_hand', value: (t) => t.onHand }, { label: 'incoming', value: (t) => t.incoming }, { label: 'low_stock_level', value: (t) => t.lowStockLevel }] },
];

/** All stock, low stock, out of stock (designs 126–128). Row opens the stock drawer. */
export function StockView() {
  const [open, setOpen] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [dialog, setDialog] = useState(null);
  const warehouses = useResource(() => inventoryService.warehouses(), []);
  useLayoutEffect(
    () => () => {
      setOpen(null);
      setDialog(null);
    },
    [],
  );
  const done = async () => {
    setReloadKey((k) => k + 1);
    if (open) setOpen(await inventoryService.getStock(open.productId));
  };

  return (
    <>
      <ListScreen
        back={{ href: '/inventory', label: 'Back to inventory overview' }}
        id="stock"
        eyebrow="Inventory"
        title="All stock"
        description="Stock per product and warehouse, incoming quantities and low-stock levels."
        actions={
          <>
            <ExportButton noun="stock" fileName="bbew-stock.csv" load={inventoryService.exportStock} groups={stockExport} />
            <Button icon={Plus} onClick={() => setDialog('adjust')}>
              Adjust stock
            </Button>
          </>
        }
        tabs={[
          { value: 'IN_STOCK', label: 'Healthy' },
          { value: 'LOW_STOCK', label: 'Low stock' },
          { value: 'OUT_OF_STOCK', label: 'Out of stock' },
        ]}
        tabLabel="Stock status"
        load={inventoryService.listStock}
        counts={inventoryService.stockCounts}
        searchPlaceholder="Search SKU, product or brand…"
        filters={[{ key: 'warehouseId', label: 'Warehouse', options: [{ value: 'ALL', label: 'All warehouses' }, ...(warehouses.data ?? []).map((w) => ({ value: w.id, label: w.code }))] }]}
        columns={stockColumnsFor(warehouses.data ?? [])}
        onRowOpen={async (t) => setOpen(await inventoryService.getStock(t.productId))}
        caption="Stock"
        reloadKey={reloadKey}
      />
      <Dialog
        open={Boolean(open)}
        onClose={() => setOpen(null)}
        size="drawer"
        title={open?.name ?? 'Stock'}
        description={open?.sku}
        footer={
          open && (
            <>
              <Button variant="secondary" icon={SlidersHorizontal} onClick={() => setDialog('level')}>
                Low-stock level
              </Button>
              <Button icon={Plus} onClick={() => setDialog('adjust')}>
                Adjust
              </Button>
            </>
          )
        }
      >
        {open && (
          <div className="flex flex-col gap-5">
            <StatusBadge status={open.status} label={STATUS_LABELS[open.status]} />
            <DefinitionList
              items={[
                { label: 'On hand (available)', value: formatInteger(open.onHand) },
                { label: 'Incoming', value: open.incoming ? `${formatInteger(open.incoming)}${open.incomingExpectedAt ? ` · due ${formatDate(open.incomingExpectedAt)}` : ''}` : '—' },
                { label: 'Low-stock level', value: open.lowStockLevel ?? 'Not set' },
                open.unit && { label: 'Unit', value: open.unit },
              ].filter(Boolean)}
            />
            <DataTable
              columns={[
                { key: 'wh', header: 'Warehouse', primary: true, cell: (w) => w.code },
                { key: 'bin', header: 'Bin', cell: (w) => w.bin ?? '—' },
                { key: 'onHand', header: 'On hand', align: 'right', mobile: 'end', cell: (w) => formatInteger(w.onHand) },
                { key: 'incoming', header: 'Incoming', align: 'right', cell: (w) => formatInteger(w.incoming) },
              ]}
              rows={open.warehouses}
              rowKey={(w) => w.warehouseId}
              caption="Per warehouse"
              minWidth="24rem"
            />
            <div>
              <h3 className="mb-2 text-body font-medium text-fg">Latest movements</h3>
              <DataTable columns={movementColumns.filter((c) => !['product'].includes(c.key))} rows={open.movements} caption="Latest movements" minWidth="36rem" empty={{ title: 'No movements yet' }} />
            </div>
          </div>
        )}
      </Dialog>
      <AdjustStockDialog key={`adj-${open?.productId ?? 'any'}`} open={dialog === 'adjust'} onClose={() => setDialog(null)} product={open ?? undefined} onDone={done} />
      {open && <LevelDialog key={`lvl-${open.productId}`} open={dialog === 'level'} onClose={() => setDialog(null)} product={open} onDone={done} />}
    </>
  );
}

function LevelDialog({ open, onClose, product, onDone }) {
  const { toast } = useToast();
  const [level, setLevel] = useState(product.lowStockLevel === null ? '' : String(product.lowStockLevel));
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Low-stock level · ${product.sku}`}
      description="Shoppers see “Low stock” at or below this total. Holders of inventory alerts are emailed when stock crosses it."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={async () => {
              await inventoryService.setThreshold(product.productId, level === '' ? null : Math.max(0, Number(level)));
              toast({ title: 'Low-stock level saved', tone: 'success' });
              onClose();
              onDone();
            }}
          >
            Save
          </Button>
        </>
      }
    >
      <TextField label="Low-stock level (blank to remove)" type="number" min={0} value={level} onChange={(e) => setLevel(e.target.value)} />
    </Dialog>
  );
}

const adjustmentColumns = [
  { key: 'ref', header: 'Adjustment', primary: true, cell: (a) => <span className="font-mono text-meta">{a.reference}</span> },
  { key: 'reason', header: 'Reason', mobile: 'subtitle', cell: (a) => humanize(a.reason) },
  { key: 'wh', header: 'Warehouse', cell: (a) => (a.toWarehouseCode ? `${a.warehouseCode} → ${a.toWarehouseCode}` : a.warehouseCode) },
  {
    key: 'lines',
    header: 'SKUs / qty',
    cell: (a) =>
      a.lines ? (
        <Stacked main={a.lines.map((l) => l.sku).join(', ')} detail={a.lines.map((l) => (l.change > 0 ? `+${l.change}` : l.change)).join(', ')} />
      ) : (
        `${formatInteger(a.itemCount)} ${a.itemCount === 1 ? 'product' : 'products'}`
      ),
  },
  { key: 'note', header: 'Reference', cell: (a) => a.note ?? '—' },
  { key: 'by', header: 'By', cell: (a) => <Stacked main={a.createdBy} detail={formatDate(a.createdAt)} /> },
  { key: 'status', header: 'Status', mobile: 'end', cell: () => <Badge tone="success">Applied</Badge> },
];

/** Stock adjustments and purchase receipts, design 129. */
export function AdjustmentsView() {
  const [adjusting, setAdjusting] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  useLayoutEffect(() => () => setAdjusting(false), []);
  return (
    <>
      <ListScreen
        back={{ href: '/inventory', label: 'Back to inventory overview' }}
        id="adjustments"
        eyebrow="Inventory"
        title="Stock adjustments and receipts"
        description="Every adjustment applies at once and can't be edited: corrections are new adjustments."
        actions={
          <Button icon={Plus} onClick={() => setAdjusting(true)}>
            Create adjustment
          </Button>
        }
        tabs={[
          { value: 'GOODS_RECEIVED', label: 'Goods received' },
          { value: 'STOCK_COUNT', label: 'Stock counts' },
          { value: 'DAMAGED', label: 'Damaged' },
          { value: 'CUSTOMER_RETURN', label: 'Returns' },
          { value: 'CORRECTION', label: 'Corrections' },
          { value: 'TRANSFER', label: 'Transfers' },
        ]}
        tabLabel="Adjustment reason"
        load={inventoryService.listAdjustments}
        searchPlaceholder="Search adjustment, SKU, reference or staff…"
        columns={adjustmentColumns}
        caption="Adjustments"
        reloadKey={reloadKey}
      />
      <AdjustStockDialog open={adjusting} onClose={() => setAdjusting(false)} onDone={() => setReloadKey((k) => k + 1)} />
    </>
  );
}

const movementColumns = [
  { key: 'ref', header: 'Movement', primary: true, cell: (m) => <Stacked main={m.reference} detail={formatDate(m.at)} mono /> },
  { key: 'product', header: 'Product and SKU', mobile: 'subtitle', cell: (m) => <Stacked main={m.name} detail={m.sku} /> },
  { key: 'type', header: 'Type', cell: (m) => <Stacked main={humanize(m.type)} detail={m.reason ? humanize(m.reason) : undefined} /> },
  { key: 'wh', header: 'Warehouse', cell: (m) => m.warehouseCode },
  { key: 'qty', header: 'Qty', align: 'right', mobile: 'end', cell: (m) => signed(m.onHandChange) },
  { key: 'after', header: 'Before → after', align: 'right', cell: (m) => `${formatInteger(m.onHandBefore)} → ${formatInteger(m.onHandAfter)}` },
  { key: 'by', header: 'Reference and staff', cell: (m) => <Stacked main={m.adjustmentReference ?? '—'} detail={m.by} /> },
];

/** Stock movement history (design 130): read-only ledger. */
export function MovementsView() {
  const [open, setOpen] = useState(null);
  useLayoutEffect(() => () => setOpen(null), []);
  return (
    <>
      <ListScreen
        back={{ href: '/inventory', label: 'Back to inventory overview' }}
        id="movements"
        eyebrow="Inventory"
        title="Stock movement history"
        description="Read-only ledger, newest first. Movements can't be edited or deleted; corrections are new movements."
        actions={<ExportButton noun="movements" fileName="bbew-stock-movements.csv" load={() => inventoryService.listMovements({})} groups={[{ id: 'all', label: 'Movement ledger', required: true, columns: [{ label: 'Movement', value: (m) => m.reference }, { label: 'At', value: (m) => m.at }, { label: 'SKU', value: (m) => m.sku }, { label: 'Type', value: (m) => m.type }, { label: 'Warehouse', value: (m) => m.warehouseCode }, { label: 'Change', value: (m) => m.onHandChange }, { label: 'After', value: (m) => m.onHandAfter }, { label: 'Adjustment', value: (m) => m.adjustmentReference }, { label: 'Staff', value: (m) => m.by }] }]} label="Export ledger" />}
        tabs={[
          { value: 'IN', label: 'Stock in' },
          { value: 'OUT', label: 'Stock out' },
          { value: 'ADJUSTMENT', label: 'Adjustments' },
          { value: 'TRANSFER', label: 'Transfers' },
          { value: 'ORDER', label: 'Orders' },
          { value: 'INCOMING', label: 'Incoming' },
        ]}
        tabLabel="Movement type"
        load={inventoryService.listMovements}
        searchPlaceholder="Search movement, SKU, adjustment or staff…"
        columns={movementColumns}
        onRowOpen={setOpen}
        caption="Stock movements"
      />
      <Dialog open={Boolean(open)} onClose={() => setOpen(null)} title={open ? `Movement ${open.reference}` : 'Movement'} description="Immutable record">
        {open && (
          <DefinitionList
            items={[
              { label: 'Product', value: `${open.name} (${open.sku})`, wide: true },
              { label: 'Type', value: open.reason ? `${humanize(open.type)} · ${humanize(open.reason)}` : humanize(open.type) },
              { label: 'Warehouse', value: open.warehouseCode },
              { label: 'Change', value: signed(open.onHandChange) },
              { label: 'Before → after', value: `${open.onHandBefore} → ${open.onHandAfter}` },
              { label: open.orderId ? 'Order' : 'Adjustment', value: open.orderId ? (
                  <Button variant="secondary" size="sm" href={`/orders/view?id=${open.orderId}`}>
                    Open the order
                  </Button>
                ) : (open.adjustmentReference ?? '—') },
              { label: 'Recorded', value: `${formatDateTime(open.at)} · ${open.by}` },
              ...(open.note ? [{ label: 'Note', value: open.note, wide: true }] : []),
            ]}
          />
        )}
      </Dialog>
    </>
  );
}

const CONDITION_LABELS = { OUT_OF_STOCK: 'Out of stock', LOW_STOCK: 'Low stock', OVERDUE_INCOMING: 'Overdue incoming' };

/** Inventory alerts, design 131. Acknowledging does not fix the stock. */
export function AlertsView() {
  const { toast } = useToast();
  const [open, setOpen] = useState(null);
  const [adjusting, setAdjusting] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  useLayoutEffect(
    () => () => {
      setOpen(null);
      setAdjusting(null);
    },
    [],
  );
  return (
    <>
      <ListScreen
        back={{ href: '/inventory', label: 'Back to inventory overview' }}
        id="inventory-alerts"
        eyebrow="Inventory"
        title="Inventory alerts"
        description="One alert per product and condition. Acknowledging an alert does not resolve the stock condition."
        tabs={[
          { value: 'OPEN', label: 'Open' },
          { value: 'ACKNOWLEDGED', label: 'Acknowledged' },
          { value: 'OUT_OF_STOCK', label: 'Out of stock' },
          { value: 'LOW_STOCK', label: 'Low stock' },
          { value: 'OVERDUE_INCOMING', label: 'Overdue incoming' },
        ]}
        tabLabel="Alert state"
        load={inventoryService.listAlerts}
        counts={inventoryService.alertCounts}
        searchPlaceholder="Search alert, SKU or product…"
        columns={[
          { key: 'ref', header: 'Alert', primary: true, cell: (a) => <span className="font-mono text-meta">{a.reference}</span> },
          { key: 'product', header: 'Product and SKU', mobile: 'subtitle', cell: (a) => <Stacked main={a.name} detail={a.sku} /> },
          { key: 'level', header: 'On hand / level', align: 'right', cell: (a) => `${formatInteger(a.onHand)} / ${a.lowStockLevel ?? '—'}` },
          { key: 'incoming', header: 'Incoming', align: 'right', cell: (a) => (a.incoming ? formatInteger(a.incoming) : '—') },
          { key: 'condition', header: 'Condition', mobile: 'end', cell: (a) => <StatusBadge status={a.condition} label={CONDITION_LABELS[a.condition]} /> },
          { key: 'state', header: 'State', cell: (a) => <Badge tone={a.state === 'OPEN' ? 'warning' : 'neutral'}>{humanize(a.state)}</Badge> },
        ]}
        onRowOpen={setOpen}
        caption="Alerts"
        reloadKey={reloadKey}
      />
      <Dialog
        open={Boolean(open)}
        onClose={() => setOpen(null)}
        title={open ? `Alert ${open.reference}` : 'Alert'}
        description={open ? CONDITION_LABELS[open.condition] : undefined}
        footer={
          open && (
            <>
              {open.state === 'OPEN' && (
                <Button
                  variant="secondary"
                  icon={CheckCheck}
                  onClick={async () => {
                    await inventoryService.acknowledge(open.productId);
                    toast({ title: 'Alert acknowledged', description: 'The stock condition is unchanged until stock is received or adjusted.' });
                    setOpen(null);
                    setReloadKey((k) => k + 1);
                  }}
                >
                  Acknowledge
                </Button>
              )}
              <Button
                icon={ClipboardList}
                onClick={async () => {
                  setAdjusting(await inventoryService.getStock(open.productId));
                  setOpen(null);
                }}
              >
                Resolve with adjustment
              </Button>
            </>
          )
        }
      >
        {open && (
          <DefinitionList
            items={[
              { label: 'Product', value: `${open.name} (${open.sku})`, wide: true },
              { label: 'On hand', value: formatInteger(open.onHand) },
              { label: 'Low-stock level', value: open.lowStockLevel ?? '—' },
              { label: 'Incoming', value: open.incoming ? `${formatInteger(open.incoming)}${open.incomingExpectedAt ? ` · expected ${formatDate(open.incomingExpectedAt)}` : ''}` : 'None' },
              { label: 'State', value: open.acknowledgedBy ? `Acknowledged by ${open.acknowledgedBy}` : 'Open' },
            ]}
          />
        )}
      </Dialog>
      {adjusting && <AdjustStockDialog key={adjusting.productId} open onClose={() => setAdjusting(null)} product={adjusting} onDone={() => setReloadKey((k) => k + 1)} />}
    </>
  );
}
