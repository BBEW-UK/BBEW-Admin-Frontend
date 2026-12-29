'use client';

import { Bell, CheckCheck, ClipboardList, History, Package, Plus, SlidersHorizontal, Truck, Warehouse } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useLayoutEffect, useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { ExportButton } from '@/components/screens/ExportDialog';
import { ActionDialog } from '@/components/screens/ActionDialog';
import { ListScreen } from '@/components/screens/ListScreen';
import { ProductCell } from '@/components/screens/ProductCell';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { SeriesChart, MeterList } from '@/components/ui/Charts';
import { DataTable, Stacked } from '@/components/ui/DataTable';
import { Dialog } from '@/components/ui/Dialog';
import { SelectField, TextField } from '@/components/ui/Field';
import { KpiGrid } from '@/components/ui/KpiCards';
import { DefinitionList, Panel } from '@/components/ui/Panel';
import { Skeleton } from '@/components/ui/States';
import { Thumb } from '@/components/ui/Thumb';
import { cn } from '@/lib/cn';
import { formatDate, formatDateTime, formatInteger, humanize } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { INVENTORY_FEATURES, inventoryService } from '@/lib/services/inventory';

import { AdjustStockDialog } from './AdjustStockDialog';

const STATUS_LABELS = { IN_STOCK: 'In stock', LOW_STOCK: 'Low stock', OUT_OF_STOCK: 'Out of stock' };
const signed = (n) => <span className={`tabular-nums ${n > 0 ? 'text-success' : n < 0 ? 'text-danger' : ''}`}>{n > 0 ? `+${formatInteger(n)}` : formatInteger(n)}</span>;

/** The first four are the client review's (ADR 0016); those with a `tab` filter the table below. */
const SUMMARY_CARDS = [
  { id: 'products', label: 'Products tracked', value: (d) => d.products, caption: () => 'Catalogue listings', tab: 'ALL' },
  { id: 'inStock', label: 'In stock', value: (d) => d.inStock, caption: () => 'Above the low-stock level', captionTone: 'success', tab: 'IN_STOCK' },
  { id: 'low', label: 'Low stock', value: (d) => d.low, caption: () => 'At or below the low-stock level', captionTone: 'warning', tab: 'LOW_STOCK' },
  { id: 'out', label: 'Out of stock', value: (d) => d.out, caption: () => 'Replenishment needed', captionTone: 'danger', tab: 'OUT_OF_STOCK' },
  { id: 'onHand', label: 'Units on hand', value: (d) => d.onHand, caption: () => 'Across all warehouses' },
  { id: 'incoming', label: 'Incoming units', value: (d) => d.incoming, caption: () => 'Expected from suppliers; not sellable' },
  { id: 'alerts', label: 'Open alerts', value: (d) => d.openAlerts, href: '/inventory/alerts' },
  { id: 'overdue', label: 'Overdue incoming', value: (d) => d.overdueIncoming, caption: () => 'Supplier delivery late', href: '/inventory/alerts?tab=OVERDUE_INCOMING' },
  { id: 'adjustments', label: 'Adjustments (30 days)', value: (d) => d.adjustments30d, href: '/inventory/adjustments' },
];

const STOCK_TABS = ['IN_STOCK', 'LOW_STOCK', 'OUT_OF_STOCK'].map((value) => ({ value, label: STATUS_LABELS[value] }));

/** Phones: two buttons to a row, filling the width. */
const HEADER_ACTIONS = 'grid w-full grid-cols-2 gap-2 max-[340px]:grid-cols-1 sm:flex sm:w-auto sm:flex-wrap';

const quantity = (n, className) => <span className={cn('font-display text-amount tabular-nums', className ?? 'text-fg')}>{formatInteger(n)}</span>;
const AVAILABLE_TONES = { LOW_STOCK: 'text-warning', OUT_OF_STOCK: 'text-danger' };

const productColumn = {
  key: 'product',
  header: 'Product',
  primary: true,
  cell: (t) => (
    <span className="flex min-w-0 items-center gap-3">
      <Thumb src={t.mainImageUrl} icon={Package} />
      <span className="min-w-0">
        <span className="line-clamp-2 lg:line-clamp-none">{t.name}</span>
        <span className="block break-all font-mono text-meta font-normal text-muted">{t.sku}</span>
      </span>
    </span>
  ),
};
const onHandColumn = { key: 'onHand', header: 'On hand', align: 'right', cell: (t) => quantity(t.onHand) };
/** Mock mode only: the API reserves nothing, so on hand is what is available. */
const reservedColumns = INVENTORY_FEATURES.reserved
  ? [
      { key: 'reserved', header: 'Reserved', align: 'right', cell: (t) => quantity(t.reserved, 'text-muted') },
      { key: 'available', header: 'Available', align: 'right', cell: (t) => quantity(t.available, AVAILABLE_TONES[t.status]) },
    ]
  : [];
const incomingColumn = { key: 'incoming', header: 'Incoming', align: 'right', cell: (t) => (t.incoming ? <Stacked main={formatInteger(t.incoming)} detail={t.incomingExpectedAt ? formatDate(t.incomingExpectedAt) : undefined} /> : '—') };
const statusColumn = { key: 'status', header: 'Status', mobile: 'subtitle', cell: (t) => <StatusBadge status={t.status} label={STATUS_LABELS[t.status]} /> };

const overviewColumns = [productColumn, onHandColumn, ...(INVENTORY_FEATURES.reserved ? reservedColumns : [incomingColumn]), statusColumn];

/** What needs action first: out of stock, then low. */
const URGENCY = { OUT_OF_STOCK: 0, LOW_STOCK: 1, IN_STOCK: 2 };
const loadByUrgency = async (query) => (await inventoryService.listStock(query)).sort((a, b) => URGENCY[a.status] - URGENCY[b.status]);

/** Inventory overview (design 125) with the stock table of the client review (ADR 0016). */
export function InventoryOverview() {
  const params = useSearchParams();
  const router = useRouter();
  const [reloadKey, setReloadKey] = useState(0);
  const summary = useResource(() => inventoryService.summary(), [reloadKey]);
  const recent = useResource(() => inventoryService.listMovements({}), [reloadKey]);
  const s = summary.data;
  const tab = params.get('tab') ?? 'ALL';

  /** Selecting the shown status again goes back to every product. */
  function showTab(value) {
    const next = new URLSearchParams(params.toString());
    if (value === 'ALL' || value === tab) next.delete('tab');
    else next.set('tab', value);
    router.replace(`?${next}`, { scroll: false });
  }
  const cards = SUMMARY_CARDS.map((card) => {
    if (!card.tab) return card;
    return { ...card, onSelect: () => showTab(card.tab), selected: card.tab === 'ALL' ? undefined : card.tab === tab };
  });

  return (
    <StockScreen
      id="inventory"
      eyebrow="Catalogue and inventory"
      title="Inventory overview"
      description="Review stock levels, reorder alerts and movements across the warehouses."
      actions={(adjust) => (
        <div className={HEADER_ACTIONS}>
          <Button variant="secondary" icon={Bell} href="/inventory/alerts">
            Alerts
          </Button>
          <Button variant="secondary" icon={History} href="/inventory/movements">
            Movements
          </Button>
          <ExportButton noun="stock" fileName="bbew-stock.csv" load={inventoryService.exportStock} groups={stockExport} label="Export CSV" />
          <Button icon={Plus} onClick={adjust}>
            Adjust stock
          </Button>
        </div>
      )}
      insights={<KpiGrid label="Inventory summary" cards={cards} data={s} error={summary.error} onRetry={summary.reload} initialCount={4} />}
      load={loadByUrgency}
      columnsFor={() => overviewColumns}
      toolbarEnd={
        <Button variant="secondary" icon={Warehouse} href="/inventory/stock" className="flex-1 sm:flex-none">
          By warehouse
        </Button>
      }
      onChanged={() => setReloadKey((k) => k + 1)}
    >
      <div className="my-5 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel title="Units on hand by category" className="lg:col-span-2">
          {!s ? (
            <Skeleton className="h-52" />
          ) : s.byCategory.length ? (
            <>
              {/* Phones: bars with full names, which do not fit under columns. */}
              <div className="sm:hidden">
                <MeterList label="Units on hand by category" max={s.byCategory[0].value} items={s.byCategory.map((c) => ({ ...c, display: formatInteger(c.value) }))} />
              </div>
              <div className="hidden sm:block">
                <SeriesChart points={s.byCategory} caption="Units on hand by category" />
              </div>
            </>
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
        <DataTable bare columns={recentColumns} rows={recent.data?.slice(0, 8)} loading={recent.loading && !recent.data} error={recent.error} caption="Recent movements" minWidth="52rem" />
      </Panel>
    </StockScreen>
  );
}

/** Stock columns, one per warehouse (the API's warehouses are not fixed). */
const stockColumnsFor = (warehouses) => [
  productColumn,
  { key: 'category', header: 'Category', mobile: 'hidden', cell: (t) => t.category ?? '—' },
  ...warehouses.map((w) => ({ key: `wh-${w.id}`, header: w.code, align: 'right', cell: (t) => formatInteger(t.warehouses.find((x) => x.warehouseId === w.id)?.onHand ?? 0) })),
  onHandColumn,
  ...reservedColumns,
  incomingColumn,
  { key: 'level', header: 'Low level', align: 'right', cell: (t) => (t.lowStockLevel ?? '—') },
  statusColumn,
];

const stockExport = [
  { id: 'sku', label: 'SKU and name', required: true, columns: [{ label: 'sku', value: (t) => t.sku }, { label: 'name', value: (t) => t.name }] },
  { id: 'qty', label: 'Quantities', columns: [{ label: 'on_hand', value: (t) => t.onHand }, ...(INVENTORY_FEATURES.reserved ? [{ label: 'reserved', value: (t) => t.reserved }, { label: 'available', value: (t) => t.available }] : []), { label: 'incoming', value: (t) => t.incoming }, { label: 'low_stock_level', value: (t) => t.lowStockLevel }] },
];

/** All stock, low stock, out of stock (designs 126–128), with a column per warehouse. */
export function StockView() {
  return (
    <StockScreen
      back={{ href: '/inventory', label: 'Back to inventory overview' }}
      id="stock"
      eyebrow="Inventory"
      title="All stock"
      description="Stock per product and warehouse, incoming quantities and low-stock levels."
      actions={(adjust) => (
        <div className={HEADER_ACTIONS}>
          <ExportButton noun="stock" fileName="bbew-stock.csv" load={inventoryService.exportStock} groups={stockExport} />
          <Button icon={Plus} onClick={adjust}>
            Adjust stock
          </Button>
        </div>
      )}
      load={inventoryService.listStock}
      columnsFor={stockColumnsFor}
    />
  );
}

/**
 * A stock table with its status tabs, search and warehouse filter. A row opens the stock
 * drawer, where the stock and its low-stock level are changed.
 * @param {{ actions: (adjust: () => void) => React.ReactNode, columnsFor: (warehouses: any[]) => any[],
 *   onChanged?: () => void, children?: React.ReactNode }} props  The rest go to ListScreen.
 */
function StockScreen({ actions, columnsFor, onChanged, children, ...list }) {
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
    onChanged?.();
    if (open) setOpen(await inventoryService.getStock(open.productId));
  };

  return (
    <>
      <ListScreen
        {...list}
        actions={actions(() => setDialog('adjust'))}
        tabs={STOCK_TABS}
        tabLabel="Stock status"
        counts={inventoryService.stockCounts}
        searchPlaceholder="Search name or SKU"
        filters={[{ key: 'warehouseId', label: 'Warehouse', options: [{ value: 'ALL', label: 'All warehouses' }, ...(warehouses.data ?? []).map((w) => ({ value: w.id, label: w.code }))] }]}
        columns={columnsFor(warehouses.data ?? [])}
        onRowOpen={async (t) => setOpen(await inventoryService.getStock(t.productId))}
        caption="Stock"
        cardColumns={3}
        reloadKey={reloadKey}
      />
      {children}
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
              <Button variant="secondary" icon={Truck} onClick={() => setDialog('incoming')}>
                Incoming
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
            <StatusBadge status={open.status} label={STATUS_LABELS[open.status]} className="self-start" />
            <DefinitionList
              columns={3}
              items={[
                { label: INVENTORY_FEATURES.reserved ? 'On hand' : 'On hand (available)', value: formatInteger(open.onHand) },
                INVENTORY_FEATURES.reserved && { label: 'Reserved', value: formatInteger(open.reserved) },
                INVENTORY_FEATURES.reserved && { label: 'Available', value: formatInteger(open.available) },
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
              <h3 className="mb-2 text-h5 text-fg">Latest movements</h3>
              <DataTable columns={movementColumns.filter((c) => !['product'].includes(c.key))} rows={open.movements} caption="Latest movements" minWidth="36rem" empty={{ title: 'No movements yet' }} />
            </div>
          </div>
        )}
      </Dialog>
      <AdjustStockDialog key={`adj-${open?.productId ?? 'any'}`} open={dialog === 'adjust'} onClose={() => setDialog(null)} product={open ?? undefined} onDone={done} />
      {open && <IncomingDialog key={`inc-${open.productId}`} open={dialog === 'incoming'} onClose={() => setDialog(null)} product={open} onDone={done} />}
      {open && <LevelDialog key={`lvl-${open.productId}`} open={dialog === 'level'} onClose={() => setDialog(null)} product={open} onDone={done} />}
    </>
  );
}

/** The quantity still to come from suppliers to one warehouse, and the day it is due. */
function IncomingDialog({ open, onClose, product, onDone }) {
  const warehouses = product.warehouses.filter((w) => w.isActive !== false);
  const valuesOf = (w) => ({
    warehouseId: w?.warehouseId ?? '',
    quantity: String(w?.incoming ?? 0),
    due: (w?.incomingExpectedAt ?? (w?.incoming ? product.incomingExpectedAt : null) ?? '').slice(0, 10),
  });
  const [form, setForm] = useState(() => valuesOf(warehouses[0]));
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title={`Incoming stock · ${product.sku}`}
      description="Stock on its way from a supplier. Shoppers can't buy it until you receive it with Adjust. Past its due date it shows as overdue."
      confirmLabel="Save"
      successMessage="Incoming stock saved"
      onConfirm={async () => {
        const quantity = Number(form.quantity);
        if (!form.warehouseId) throw new Error('Choose a warehouse.');
        if (form.quantity.trim() === '' || !Number.isInteger(quantity) || quantity < 0) throw new Error('Enter a whole number, or 0 when nothing is on its way.');
        await inventoryService.setIncoming(product.productId, form.warehouseId, quantity, form.due || null);
        onDone();
      }}
    >
      <SelectField
        label="Warehouse"
        value={form.warehouseId}
        onChange={(e) => setForm(valuesOf(warehouses.find((w) => w.warehouseId === e.target.value)))}
        options={warehouses.map((w) => ({ value: w.warehouseId, label: w.code }))}
      />
      <TextField label="Quantity on its way" type="number" min={0} value={form.quantity} onChange={(e) => setForm((f) => ({ ...f, quantity: e.target.value }))} />
      <TextField label="Due date (optional)" type="date" value={form.due} onChange={(e) => setForm((f) => ({ ...f, due: e.target.value }))} />
    </ActionDialog>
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
  { key: 'product', header: 'Product and SKU', mobile: 'subtitle', cell: (m) => <ProductCell name={m.name} sku={m.sku} src={m.mainImageUrl} truncate /> },
  { key: 'type', header: 'Type', cell: (m) => <Stacked main={humanize(m.type)} detail={m.reason ? humanize(m.reason) : undefined} /> },
  { key: 'wh', header: 'Warehouse', cell: (m) => m.warehouseCode },
  { key: 'qty', header: 'Qty', align: 'right', mobile: 'end', cell: (m) => signed(m.onHandChange) },
  { key: 'after', header: 'Before → after', align: 'right', cell: (m) => `${formatInteger(m.onHandBefore)} → ${formatInteger(m.onHandAfter)}` },
  { key: 'by', header: 'Reference and staff', cell: (m) => <Stacked main={m.adjustmentReference ?? '—'} detail={m.by} /> },
];

/** Phones: the overview shows what moved; the history has the rest. */
const recentColumns = movementColumns.map((c) => (['after', 'by'].includes(c.key) ? { ...c, mobile: 'hidden' } : c));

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
          { key: 'product', header: 'Product and SKU', mobile: 'subtitle', cell: (a) => <ProductCell name={a.name} sku={a.sku} src={a.mainImageUrl} truncate /> },
          { key: 'level', header: 'Available / level', align: 'right', cell: (a) => `${formatInteger(a.available)} / ${a.lowStockLevel ?? '—'}` },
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
              { label: 'Available', value: formatInteger(open.available) },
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
