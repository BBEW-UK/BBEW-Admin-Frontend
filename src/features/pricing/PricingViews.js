'use client';

import { Plus, Search, Trash2, Users } from 'lucide-react';
import { useLayoutEffect, useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import { ActionDialog } from '@/components/screens/ActionDialog';
import { CustomerTypeBadge } from '@/components/screens/cells';
import { ProductCell } from '@/components/screens/ProductCell';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { DataTable, Stacked } from '@/components/ui/DataTable';
import { Dialog } from '@/components/ui/Dialog';
import { SelectField, TextField } from '@/components/ui/Field';
import { KpiGrid } from '@/components/ui/KpiCards';
import { DefinitionList, Panel } from '@/components/ui/Panel';
import { ErrorState, ListSkeleton } from '@/components/ui/States';
import { Tabs } from '@/components/ui/Tabs';
import { errorMessage } from '@/lib/api/errors';
import { formatDate, formatMoney } from '@/lib/format';
import { useDebouncedValue } from '@/lib/hooks/useDebouncedValue';
import { useResource } from '@/lib/hooks/useResource';
import { pricingService } from '@/lib/services/pricing';

const PROMO_LABELS = { RUNNING: 'Running', SCHEDULED: 'Scheduled', ENDED: 'Ended', INACTIVE: 'Inactive' };
const DISCOUNT_LABELS = { PERCENT_OFF: 'Percentage off', AMOUNT_OFF: 'Amount off', FIXED_PRICE: 'Fixed price' };
const AUDIENCE_LABELS = { EVERYONE: 'Everyone', RETAIL: 'Retail shoppers', TRADE: 'Trade accounts', GROUPS: 'Customer groups' };
const SOURCE_LABELS = { QUOTE: 'Quote price', ACCOUNT_OVERRIDE: 'Agreed price', ACCOUNT_LIST: 'Account price list', GROUP_LIST: 'Group price list', TRADE_LIST: 'Trade list', RETAIL_LIST: 'Retail list' };
/** Sources promotions never discount further. */
const UNDISCOUNTED_SOURCES = ['QUOTE', 'ACCOUNT_OVERRIDE', 'ACCOUNT_LIST'];
const TARGET_LABELS = { PRODUCT: ['product', 'products'], BRAND: ['brand', 'brands'], CATEGORY: ['category', 'categories'] };
/** "Name (code)" when the account has a code (live accounts have none yet). */
const accountLabel = (a) => (a.code ? `${a.name} (${a.code})` : a.name);

/** What a promotion covers: names in the mock, counts per kind from the API. */
function targetsSummary(targets) {
  const included = targets.filter((t) => !t.exclude);
  if (included.length && included.every((t) => t.name)) return included.map((t) => t.name).join(', ');
  const parts = Object.entries(TARGET_LABELS)
    .map(([kind, [one, many]]) => {
      const n = included.filter((t) => t.kind === kind).length;
      return n ? `${n} ${n === 1 ? one : many}` : null;
    })
    .filter(Boolean);
  return parts.join(', ') || 'No products chosen';
}

const discountText = (p) => (p.discountType === 'PERCENT_OFF' ? `${p.discountValue}% off` : p.discountType === 'AMOUNT_OFF' ? `${formatMoney(p.discountValue)} off${p.scope === 'BASKET' ? ' the basket' : ' each'}` : `Fixed ${formatMoney(p.discountValue)}`);

function ProductPicker({ label = 'Product', value, onChange }) {
  const [q, setQ] = useState('');
  const term = useDebouncedValue(q, 250);
  const results = useResource(() => pricingService.products(term), [term]);
  return (
    <div className="flex flex-col gap-2">
      <TextField label={`Find ${label.toLowerCase()}`} type="search" icon={Search} value={q} onChange={(e) => setQ(e.target.value)} placeholder="SKU or name…" />
      <SelectField label={label} value={value} onChange={(e) => onChange(e.target.value)} options={[{ value: '', label: 'Choose a product' }, ...(results.data ?? []).map((p) => ({ value: p.id, label: `${p.name} (${p.sku})` }))]} />
    </div>
  );
}

const SUMMARY_CARDS = [
  { id: 'lists', label: 'Active price lists', value: (d) => d.lists, caption: (d) => `${d.customLists} custom` },
  { id: 'accounts', label: 'Accounts with own pricing', value: (d) => d.accountsWithPricing, href: '/customers/discounts' },
  { id: 'breaks', label: 'Quantity breaks', value: (d) => d.breaks },
  { id: 'promos', label: 'Running promotions', value: (d) => d.running, caption: (d) => `${d.scheduled} scheduled · ${d.coupons} coupons` },
];

const VIEWS = [
  { value: 'lists', label: 'Price lists' },
  { value: 'groups', label: 'Customer groups' },
  { value: 'promotions', label: 'Promotions' },
  { value: 'check', label: 'Price check' },
];

/** Trade pricing and discounts, design 37: price lists, groups, promotions and a price check. */
export function PricingView() {
  const [view, setView] = useState('lists');
  const summary = useResource(() => pricingService.summary(), [view]);
  return (
    <>
      <PageHeader
        eyebrow="Pricing"
        title="Trade pricing and discounts"
        description="Prices are ex VAT. A price comes from the account's agreed price, its own list, its group's list, then Trade or Retail; promotions never reduce agreed prices or account lists, and nothing stacks."
        actions={
          <Button variant="secondary" href="/customers/discounts">
            Customer pricing
          </Button>
        }
      />
      <KpiGrid label="Pricing summary" cards={SUMMARY_CARDS} data={summary.data} error={summary.error} onRetry={summary.reload} className="mb-5" />
      <Tabs tabs={VIEWS} value={view} onChange={setView} ariaLabel="Pricing sections" variant="underline" className="mb-4" />
      {view === 'lists' && <PriceLists />}
      {view === 'groups' && <Groups />}
      {view === 'promotions' && <Promotions />}
      {view === 'check' && <PriceCheck />}
    </>
  );
}

// ------------------------------------------------------------------- price lists

function PriceLists() {
  const { toast } = useToast();
  const [reloadKey, setReloadKey] = useState(0);
  const [open, setOpen] = useState(null);
  const [creating, setCreating] = useState(false);
  const [removing, setRemoving] = useState(null);
  const [name, setName] = useState('');
  useLayoutEffect(
    () => () => {
      setOpen(null);
      setRemoving(null);
      setCreating(false);
    },
    [],
  );
  const list = useResource(() => pricingService.priceLists(), [reloadKey]);
  return (
    <>
      <div className="mb-3 flex justify-end">
        <Button icon={Plus} onClick={() => setCreating(true)}>
          New custom list
        </Button>
      </div>
      <DataTable
        caption="Price lists"
        rows={list.data}
        error={list.error}
        onRetry={list.reload}
        onRowOpen={setOpen}
        columns={[
          { key: 'name', header: 'Price list', primary: true, cell: (l) => <Stacked main={l.name} detail={l.description} /> },
          { key: 'kind', header: 'Kind', mobile: 'subtitle', cell: (l) => (l.kind === 'CUSTOM' ? 'Custom' : `Standard (${l.kind === 'TRADE' ? 'Trade' : 'Retail'})`) },
          { key: 'products', header: 'Products', align: 'right', cell: (l) => l.productCount },
          { key: 'breaks', header: 'Quantity breaks', align: 'right', cell: (l) => l.breakCount ?? '—' },
          { key: 'used', header: 'Used by', cell: (l) => (l.kind === 'CUSTOM' ? `${l.groupCount} groups · ${l.accountCount} accounts` : 'Applied automatically') },
          { key: 'status', header: 'Status', mobile: 'end', cell: (l) => <StatusBadge status={l.isActive ? 'ACTIVE' : 'INACTIVE'} /> },
        ]}
      />
      {open && (
        <ListDrawer
          key={open.id}
          list={open}
          onClose={() => setOpen(null)}
          onChanged={() => setReloadKey((k) => k + 1)}
          onToggle={async () => {
            try {
              await pricingService.setListActive(open.id, !open.isActive);
              toast({ title: open.isActive ? 'List deactivated' : 'List activated', tone: 'success' });
              // Stay open: once it is inactive, the list can be removed from here.
              setOpen({ ...open, isActive: !open.isActive });
              setReloadKey((k) => k + 1);
            } catch (e) {
              toast({ title: errorMessage(e), tone: 'danger' });
            }
          }}
          onRemove={() => {
            setRemoving(open);
            setOpen(null);
          }}
        />
      )}
      <ActionDialog
        open={Boolean(removing)}
        onClose={() => setRemoving(null)}
        title={`Remove ${removing?.name ?? 'price list'}?`}
        description="The list and its prices are deleted for good. Orders already placed keep the prices they were charged."
        confirmLabel="Remove list"
        tone="danger"
        successMessage="Price list removed"
        onConfirm={async () => {
          await pricingService.deleteList(removing.id);
          setReloadKey((k) => k + 1);
        }}
      />
      <ActionDialog
        open={creating}
        onClose={() => setCreating(false)}
        title="New custom price list"
        description="Assign it to customer groups or individual accounts."
        confirmLabel="Create list"
        successMessage="Price list created"
        onConfirm={async () => {
          await pricingService.createList({ name });
          setName('');
          setReloadKey((k) => k + 1);
        }}
      >
        <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} />
      </ActionDialog>
    </>
  );
}

function ListDrawer({ list: l, onClose, onChanged, onToggle, onRemove }) {
  const { toast } = useToast();
  const [q, setQ] = useState('');
  const [extra, setExtra] = useState(0);
  const term = useDebouncedValue(q, 250);
  const rows = useResource(() => pricingService.listPrices(l.id, { q: term }), [term, extra]);
  const [form, setForm] = useState({ productId: '', minQuantity: '1', unitPrice: '' });
  const [error, setError] = useState(null);
  const refresh = () => {
    setExtra((k) => k + 1);
    onChanged();
  };
  return (
    <Dialog
      open
      onClose={onClose}
      size="drawer-lg"
      title={l.name}
      description={`${l.description} Prices ex VAT; VAT shown at 20%.`}
      footer={
        l.kind === 'CUSTOM' && (
          <>
            {l.isActive && (
              <p className="mr-auto self-center text-caption text-muted">
                {l.groupCount || l.accountCount ? 'Groups or accounts use this list. Move them to another one, then you can deactivate and remove it.' : 'Deactivate the list to be able to remove it.'}
              </p>
            )}
            <Button variant="secondary" onClick={onToggle} disabled={l.isActive && Boolean(l.groupCount || l.accountCount)}>
              {l.isActive ? 'Deactivate list' : 'Activate list'}
            </Button>
            {!l.isActive && (
              <Button variant="danger" icon={Trash2} onClick={onRemove}>
                Remove list
              </Button>
            )}
          </>
        )
      }
    >
      <div className="flex flex-col gap-4">
        <fieldset className="grid gap-3 rounded-md border border-border p-4">
          <legend className="px-1 text-body font-semibold text-fg">Set a price or quantity break</legend>
          <ProductPicker value={form.productId} onChange={(productId) => setForm((f) => ({ ...f, productId }))} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <TextField label="From quantity" type="number" min={1} value={form.minQuantity} onChange={(e) => setForm((f) => ({ ...f, minQuantity: e.target.value }))} hint="1 is the base price" />
            <TextField label="Unit price ex VAT (£)" inputMode="decimal" value={form.unitPrice} onChange={(e) => setForm((f) => ({ ...f, unitPrice: e.target.value }))} />
          </div>
          {error && (
            <p role="alert" className="text-body text-danger">
              {error}
            </p>
          )}
          <Button
            className="justify-self-start"
            disabled={!form.productId}
            onClick={async () => {
              setError(null);
              try {
                await pricingService.setPrice(l.id, form);
                toast({ title: 'Price saved', tone: 'success' });
                setForm((f) => ({ ...f, unitPrice: '' }));
                refresh();
              } catch (e) {
                setError(errorMessage(e));
              }
            }}
          >
            Save price
          </Button>
        </fieldset>
        <TextField label="Search this list" type="search" icon={Search} value={q} onChange={(e) => setQ(e.target.value)} placeholder="SKU or name…" />
        {rows.data ? (
          <ul className="flex flex-col divide-y divide-border">
            {rows.data.map((r) => (
              <li key={r.product.id} className="py-3">
                <ProductCell name={r.product.name} sku={r.product.sku} src={r.product.imageUrl} className="text-body" />
                <ul className="mt-1 flex flex-col">
                  {r.breaks.map((b) => (
                    <li key={b.minQuantity} className="flex items-center justify-between gap-2 text-body">
                      <span>
                        <span className="text-muted">{b.minQuantity === 1 ? 'Base' : `${b.minQuantity}+`}</span> <span className="tabular-nums text-fg">{formatMoney(b.unitPrice.net)}</span> {b.unitPrice.gross != null && <span className="text-meta text-muted">({formatMoney(b.unitPrice.gross)} inc VAT)</span>}
                      </span>
                      <Button
                        size="icon"
                        variant="ghost"
                        icon={Trash2}
                        aria-label={`Remove ${b.minQuantity === 1 ? 'base price' : `${b.minQuantity}+ break`} for ${r.product.name}`}
                        onClick={async () => {
                          await pricingService.removePrice(l.id, { productId: r.product.id, minQuantity: b.minQuantity });
                          refresh();
                        }}
                      />
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        ) : (
          <ListSkeleton rows={5} />
        )}
      </div>
    </Dialog>
  );
}

// ------------------------------------------------------------------- customer groups

function Groups() {
  const [reloadKey, setReloadKey] = useState(0);
  const [editing, setEditing] = useState(null);
  const [members, setMembers] = useState(null);
  useLayoutEffect(
    () => () => {
      setEditing(null);
      setMembers(null);
    },
    [],
  );
  const groups = useResource(() => pricingService.groups(), [reloadKey]);
  const lists = useResource(() => pricingService.priceLists(), []);
  const reload = () => setReloadKey((k) => k + 1);
  const current = members && groups.data?.find((g) => g.id === members);
  return (
    <>
      <div className="mb-3 flex justify-end">
        <Button icon={Plus} onClick={() => setEditing({ name: '', description: '', priceListId: '' })}>
          New group
        </Button>
      </div>
      <DataTable
        caption="Customer groups"
        rows={groups.data}
        error={groups.error}
        onRetry={groups.reload}
        onRowOpen={(g) => setEditing({ ...g, priceListId: g.priceListId ?? '' })}
        columns={[
          { key: 'name', header: 'Group', primary: true, cell: (g) => <Stacked main={g.name} detail={g.description} /> },
          { key: 'list', header: 'Price list', mobile: 'subtitle', cell: (g) => g.priceList?.name ?? 'None (promotions only)' },
          { key: 'promos', header: 'Promotions', align: 'right', cell: (g) => g.promotionCount },
          {
            key: 'members',
            header: 'Members',
            mobile: 'end',
            cell: (g) => (
              <Button
                size="md"
                variant="secondary"
                icon={Users}
                onClick={(e) => {
                  e.stopPropagation();
                  setMembers(g.id);
                }}
              >
                {g.memberCount}
              </Button>
            ),
          },
        ]}
      />
      {editing && (
        <GroupDialog key={editing.id ?? 'new'} group={editing} lists={(lists.data ?? []).filter((l) => l.kind === 'CUSTOM' && l.isActive)} onClose={() => setEditing(null)} onDone={reload} />
      )}
      {current && <MembersDrawer key={current.id} group={current} onClose={() => setMembers(null)} onChanged={reload} />}
    </>
  );
}

function GroupDialog({ group, lists, onClose, onDone }) {
  const [form, setForm] = useState(group);
  return (
    <ActionDialog
      open
      onClose={onClose}
      title={group.id ? `Edit ${group.name}` : 'New customer group'}
      description="An account belongs to one group at most."
      confirmLabel="Save group"
      successMessage="Group saved"
      onConfirm={async () => {
        await pricingService.saveGroup(form);
        onDone();
      }}
    >
      <TextField label="Name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
      <TextField label="Description" value={form.description ?? ''} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
      <SelectField label="Price list" value={form.priceListId} onChange={(e) => setForm((f) => ({ ...f, priceListId: e.target.value }))} options={[{ value: '', label: 'None (promotions only)' }, ...lists.map((l) => ({ value: l.id, label: l.name }))]} />
    </ActionDialog>
  );
}

function MembersDrawer({ group, onClose, onChanged }) {
  const { toast } = useToast();
  const [accountId, setAccountId] = useState('');
  const [error, setError] = useState(null);
  const [extra, setExtra] = useState(0);
  const all = useResource(() => pricingService.allAccounts(), []);
  const detail = useResource(() => pricingService.group(group.id), [extra]);
  const members = detail.data?.members ?? [];
  const changed = () => {
    setExtra((k) => k + 1);
    onChanged();
  };
  return (
    <Dialog open onClose={onClose} size="drawer" title={`${group.name} members`} description="Members get the group's price list and group promotions.">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end gap-2">
          <SelectField
            label="Add an account"
            className="min-w-48 flex-1"
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            options={[{ value: '', label: 'Choose an account' }, ...(all.data ?? []).filter((a) => !members.some((m) => m.accountId === a.id)).map((a) => ({ value: a.id, label: accountLabel(a) }))]}
          />
          <Button
            disabled={!accountId}
            onClick={async () => {
              setError(null);
              try {
                await pricingService.addMember(group.id, accountId);
                toast({ title: 'Account added', tone: 'success' });
                setAccountId('');
                changed();
              } catch (e) {
                setError(errorMessage(e));
              }
            }}
          >
            Add
          </Button>
        </div>
        {error && (
          <p role="alert" className="text-body text-danger">
            {error}
          </p>
        )}
        {detail.error ? (
          <ErrorState error={detail.error} onRetry={detail.reload} />
        ) : !detail.data ? (
          <ListSkeleton rows={3} />
        ) : members.length === 0 ? (
          <p className="text-caption text-muted">No members yet.</p>
        ) : null}
        <ul className="flex flex-col divide-y divide-border">
          {members.map((m) => (
            <li key={m.accountId} className="flex items-center justify-between gap-2 py-2">
              <Stacked main={m.name} detail={m.code ?? (m.accountType === 'TRADE' ? 'Trade' : 'Retail')} />
              <Button
                size="icon"
                variant="ghost"
                icon={Trash2}
                aria-label={`Remove ${m.name}`}
                onClick={async () => {
                  try {
                    await pricingService.removeMember(group.id, m.accountId);
                    changed();
                  } catch (e) {
                    setError(errorMessage(e));
                  }
                }}
              />
            </li>
          ))}
        </ul>
      </div>
    </Dialog>
  );
}

// ------------------------------------------------------------------- promotions

const PROMO_TABS = [
  { value: 'ALL', label: 'All' },
  { value: 'RUNNING', label: 'Running' },
  { value: 'SCHEDULED', label: 'Scheduled' },
  { value: 'ENDED', label: 'Ended' },
  { value: 'INACTIVE', label: 'Inactive' },
  { value: 'COUPON', label: 'With coupons' },
];

function Promotions() {
  const { toast } = useToast();
  const [tab, setTab] = useState('ALL');
  const [reloadKey, setReloadKey] = useState(0);
  const [editing, setEditing] = useState(null);
  useLayoutEffect(() => () => setEditing(null), []);
  const list = useResource(() => pricingService.promotions({ tab }), [tab, reloadKey]);
  const counts = useResource(() => pricingService.promotionCounts(), [reloadKey]);
  const groups = useResource(() => pricingService.groups(), []);
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <Tabs tabs={PROMO_TABS.map((t) => ({ ...t, count: counts.data?.[t.value] }))} value={tab} onChange={setTab} ariaLabel="Promotion status" />
        <Button icon={Plus} onClick={() => setEditing({ name: '', scope: 'LINE', discountType: 'PERCENT_OFF', discountValue: '', audience: 'EVERYONE', groupIds: [], appliesToAllProducts: true, targets: [], minQuantity: 1, minSubtotal: null, startsAt: '', endsAt: '', isActive: true, requiresCoupon: false })}>
          New promotion
        </Button>
      </div>
      <DataTable
        caption="Promotions"
        rows={list.data}
        error={list.error}
        onRetry={list.reload}
        onRowOpen={(p) => setEditing({ ...p, startsAt: p.startsAt?.slice(0, 10) ?? '', endsAt: p.endsAt?.slice(0, 10) ?? '', minSubtotal: p.minSubtotal ?? '' })}
        columns={[
          { key: 'name', header: 'Promotion', primary: true, cell: (p) => <Stacked main={p.name} detail={discountText(p)} /> },
          { key: 'audience', header: 'Who', mobile: 'subtitle', cell: (p) => (p.audience === 'GROUPS' ? p.groups.map((g) => g.name).join(', ') : AUDIENCE_LABELS[p.audience]) },
          { key: 'applies', header: 'Applies to', cell: (p) => (p.appliesToAllProducts ? 'All products' : targetsSummary(p.targets)) },
          { key: 'dates', header: 'Runs', cell: (p) => `${p.startsAt ? formatDate(p.startsAt) : 'Now'} – ${p.endsAt ? formatDate(p.endsAt) : 'no end'}` },
          { key: 'coupon', header: 'Coupon', cell: (p) => (p.requiresCoupon ? (p.couponCount ? `${p.couponCount} ${p.couponCount === 1 ? 'code' : 'codes'}` : 'Needs a coupon') : '—') },
          { key: 'status', header: 'Status', mobile: 'end', cell: (p) => <StatusBadge status={p.status === 'RUNNING' ? 'ACTIVE' : p.status} label={PROMO_LABELS[p.status]} /> },
        ]}
      />
      {editing && (
        <PromotionDialog
          key={editing.id ?? 'new'}
          promotion={editing}
          groups={groups.data ?? []}
          onClose={() => setEditing(null)}
          onDone={() => setReloadKey((k) => k + 1)}
          onToggle={
            editing.id
              ? async () => {
                  await pricingService.setPromotionActive(editing.id, !editing.isActive);
                  toast({ title: editing.isActive ? 'Promotion switched off' : 'Promotion switched on', tone: 'success' });
                  setEditing(null);
                  setReloadKey((k) => k + 1);
                }
              : null
          }
        />
      )}
    </>
  );
}

function PromotionDialog({ promotion, groups, onClose, onDone, onToggle }) {
  const [form, setForm] = useState(promotion);
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  return (
    <ActionDialog
      open
      onClose={onClose}
      size="lg"
      title={promotion.id ? `Edit ${promotion.name}` : 'New promotion'}
      description="Promotions apply to the source price; the cheapest result wins and nothing stacks. Agreed prices and account lists are never discounted."
      confirmLabel="Save promotion"
      successMessage="Promotion saved"
      onConfirm={async () => {
        await pricingService.savePromotion({ ...form, startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : null, endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : null });
        onDone();
      }}
    >
      <TextField label="Name" value={form.name} onChange={(e) => set({ name: e.target.value })} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <SelectField label="Applies to" value={form.scope} onChange={(e) => set({ scope: e.target.value, discountType: e.target.value === 'BASKET' && form.discountType === 'FIXED_PRICE' ? 'AMOUNT_OFF' : form.discountType })} options={[{ value: 'LINE', label: 'Each line' }, { value: 'BASKET', label: 'The basket' }]} />
        <SelectField label="Discount" value={form.discountType} onChange={(e) => set({ discountType: e.target.value })} options={Object.entries(DISCOUNT_LABELS).filter(([k]) => form.scope === 'LINE' || k !== 'FIXED_PRICE').map(([value, label]) => ({ value, label }))} />
        <TextField label={form.discountType === 'PERCENT_OFF' ? 'Percentage' : 'Amount (£ ex VAT)'} inputMode="decimal" value={form.discountValue} onChange={(e) => set({ discountValue: e.target.value })} />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <SelectField label="Who gets it" value={form.audience} onChange={(e) => set({ audience: e.target.value })} options={Object.entries(AUDIENCE_LABELS).map(([value, label]) => ({ value, label }))} />
        {form.audience === 'GROUPS' && (
          <SelectField label="Customer group" value={form.groupIds[0] ?? ''} onChange={(e) => set({ groupIds: e.target.value ? [e.target.value] : [] })} options={[{ value: '', label: 'Choose a group' }, ...groups.map((g) => ({ value: g.id, label: g.name }))]} />
        )}
        {form.scope === 'BASKET' && <TextField label="Minimum basket (£ ex VAT)" inputMode="decimal" value={form.minSubtotal ?? ''} onChange={(e) => set({ minSubtotal: e.target.value })} />}
        <TextField label="Starts" type="date" value={form.startsAt} onChange={(e) => set({ startsAt: e.target.value })} hint="Blank: straight away" />
        <TextField label="Ends" type="date" value={form.endsAt} onChange={(e) => set({ endsAt: e.target.value })} hint="Blank: no end date" />
      </div>
      <Checkbox checked={form.appliesToAllProducts} onChange={(e) => set({ appliesToAllProducts: e.target.checked })} label="All products" description={form.appliesToAllProducts ? undefined : form.targets?.length ? `Keeps its ${targetsSummary(form.targets)}. Choosing products, brands and categories here is still to come.` : 'Choosing products, brands and categories here is still to come; leave this on for now.'} />
      <Checkbox checked={form.requiresCoupon} onChange={(e) => set({ requiresCoupon: e.target.checked })} label="Only with a coupon code" />
      {onToggle && (
        <Button variant="ghost" className="self-start" onClick={onToggle}>
          {promotion.isActive ? 'Switch off this promotion' : 'Switch on this promotion'}
        </Button>
      )}
    </ActionDialog>
  );
}

// ------------------------------------------------------------------- price check

function PriceCheck() {
  const [accountId, setAccountId] = useState('');
  const [productId, setProductId] = useState('');
  const [qty, setQty] = useState('1');
  const accounts = useResource(() => pricingService.allAccounts(), []);
  const result = useResource(() => (productId ? pricingService.preview({ accountId, productId, quantity: qty }) : Promise.resolve(null)), [accountId, productId, qty]);
  const compared = useResource(() => (productId ? pricingService.compare({ productId, quantity: qty }) : Promise.resolve(null)), [productId, qty]);
  const r = result.data;
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
      <Panel title="Check a price" description="What a customer pays for one line today">
        <div className="flex flex-col gap-4">
          <SelectField label="Customer" value={accountId} onChange={(e) => setAccountId(e.target.value)} options={[{ value: '', label: 'Shopper without an account (Retail)' }, ...(accounts.data ?? []).map((a) => ({ value: a.id, label: accountLabel(a) }))]} />
          <ProductPicker value={productId} onChange={setProductId} />
          <TextField label="Quantity" type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} />
        </div>
      </Panel>
      {productId && (
        <Panel title="Trade and Retail price" description="List prices for this quantity, before promotions" className="lg:order-last lg:col-span-2">
          <PriceComparison data={compared.data} error={compared.error} onRetry={compared.reload} />
        </Panel>
      )}
      <Panel title="Result">
        {!r ? (
          <p className="text-caption text-muted">Choose a product.</p>
        ) : r.status === 'NO_PRICE' ? (
          <p className="text-body text-fg">{r.reason ?? `No price for ${r.product.name} in any list that applies.`}</p>
        ) : (
          <DefinitionList
            columns={1}
            items={[
              { label: 'Product', value: `${r.product.name} (${r.product.sku})` },
              { label: 'Price from', value: `${SOURCE_LABELS[r.source.kind] ?? r.source.kind}${r.source.label && r.source.kind !== 'ACCOUNT_OVERRIDE' ? `: ${r.source.label}` : ''}${r.breakQuantity > 1 ? ` · ${r.breakQuantity}+ break` : ''}` },
              { label: 'Source price', value: `${formatMoney(r.basePrice.net)} ex VAT` },
              { label: 'Promotion', value: r.promotion ? r.promotion.name : UNDISCOUNTED_SOURCES.includes(r.source.kind) ? 'Not applied to this price source' : 'None eligible' },
              { label: 'Unit price', value: `${formatMoney(r.unitPrice.net)} ex VAT · ${formatMoney(r.unitPrice.gross)} inc VAT` },
              { label: `Line total (${r.quantity})`, value: `${formatMoney(r.lineTotal.net)} ex VAT · ${formatMoney(r.lineTotal.gross)} inc VAT` },
            ]}
          />
        )}
      </Panel>
    </div>
  );
}

/** The two list prices of a product side by side, with what a Trade account saves. */
function PriceComparison({ data, error, onRetry }) {
  if (error) return <ErrorState error={error} onRetry={onRetry} />;
  if (!data) return <ListSkeleton rows={2} />;
  const side = (label, price) => (
    <div className="rounded-md border border-border p-4">
      <p className="text-body font-semibold text-fg">{label}</p>
      {price ? (
        <>
          <p className="mt-1 font-display text-section text-fg tabular-nums">{formatMoney(price.net)}</p>
          <p className="text-meta text-muted">
            ex VAT{price.gross != null && ` · ${formatMoney(price.gross)} inc VAT`}
            {price.breakQuantity > 1 && ` · ${price.breakQuantity}+ price`}
          </p>
        </>
      ) : (
        <p className="mt-1 text-caption text-muted">Not in this list</p>
      )}
    </div>
  );
  return (
    <div className="flex flex-col gap-4">
      <ProductCell name={data.product.name} sku={data.product.sku} src={data.product.imageUrl} size="md" className="text-body" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {side('Trade price', data.trade)}
        {side('Retail price', data.retail)}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------- customer discounts (27)

const ACCOUNT_FILTERS = [
  { value: 'ALL', label: 'Any personal pricing' },
  { value: 'AGREED', label: 'Agreed prices' },
  { value: 'LIST', label: 'Own price list' },
  { value: 'GROUP', label: 'In a group' },
];

/** Customer discounts, design 27: each account's own list, group and agreed prices. */
export function CustomerDiscountsView() {
  const [filter, setFilter] = useState('ALL');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null);
  const [assigning, setAssigning] = useState(false);
  const [pick, setPick] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  useLayoutEffect(
    () => () => {
      setOpen(null);
      setAssigning(false);
    },
    [],
  );
  const term = useDebouncedValue(q, 300);
  const list = useResource(() => pricingService.accounts({ q: term, filter }), [term, filter, reloadKey]);
  const all = useResource(() => pricingService.allAccounts(), []);
  const summary = useResource(() => pricingService.summary(), [reloadKey]);
  return (
    <>
      <PageHeader
        back={{ href: '/customers', label: 'Back to customers' }}
        eyebrow="Customers"
        title="Customer pricing"
        description="Agreed prices and price lists for individual accounts. An agreed price wins over every list and is never discounted further."
        actions={
          <>
            <Button variant="secondary" href="/pricing">
              Price lists and promotions
            </Button>
            <Button icon={Plus} onClick={() => setAssigning(true)}>
              Set up an account
            </Button>
          </>
        }
      />
      <KpiGrid
        label="Customer pricing summary"
        data={summary.data}
        className="mb-5"
        cards={[
          { id: 'accounts', label: 'Accounts with own pricing', value: (d) => d.accountsWithPricing },
          { id: 'agreed', label: 'Agreed prices', value: (d) => d.agreedPrices },
          { id: 'groups', label: 'Customer groups', value: (d) => d.groups },
          { id: 'lists', label: 'Custom price lists', value: (d) => d.customLists },
        ]}
      />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <Tabs tabs={ACCOUNT_FILTERS} value={filter} onChange={setFilter} ariaLabel="Pricing type" />
        <TextField label="Search accounts" hideLabel type="search" icon={Search} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search account name or code…" className="sm:w-72" />
      </div>
      <DataTable
        caption="Accounts with personal pricing"
        rows={list.data}
        error={list.error}
        onRetry={list.reload}
        onRowOpen={(a) => setOpen(a.id)}
        empty={{ title: 'No accounts', description: 'No account matches this filter.' }}
        columns={[
          { key: 'name', header: 'Account', primary: true, cell: (a) => <Stacked main={a.name} detail={a.code} /> },
          { key: 'type', header: 'Type', mobile: 'subtitle', cell: (a) => <CustomerTypeBadge type={a.type} /> },
          { key: 'list', header: 'Own price list', cell: (a) => a.priceList?.name ?? '—' },
          { key: 'group', header: 'Group', cell: (a) => a.group?.name ?? '—' },
          { key: 'agreed', header: 'Agreed prices', align: 'right', mobile: 'end', cell: (a) => (a.agreedCount ? <span className="flex items-center justify-end gap-1.5">{a.agreedCount}{a.expiringSoon > 0 && <Badge tone="warning">{a.expiringSoon} ending soon</Badge>}</span> : '—') },
        ]}
      />
      {open && <AccountPricingDrawer key={open} accountId={open} onClose={() => setOpen(null)} onChanged={() => setReloadKey((k) => k + 1)} />}
      <ActionDialog
        open={assigning}
        onClose={() => setAssigning(false)}
        title="Set up customer pricing"
        confirmLabel="Continue"
        onConfirm={async () => {
          if (!pick) throw new Error('Choose an account.');
          setOpen(pick);
          setPick('');
        }}
      >
        <SelectField label="Account" value={pick} onChange={(e) => setPick(e.target.value)} options={[{ value: '', label: 'Choose an account' }, ...(all.data ?? []).map((a) => ({ value: a.id, label: accountLabel(a) }))]} />
      </ActionDialog>
    </>
  );
}

function AccountPricingDrawer({ accountId, onClose, onChanged }) {
  const { toast } = useToast();
  const [extra, setExtra] = useState(0);
  const data = useResource(() => pricingService.account(accountId), [extra]);
  const lists = useResource(() => pricingService.priceLists(), []);
  const [form, setForm] = useState({ productId: '', minQuantity: '1', unitPrice: '', validFrom: '', validTo: '', note: '' });
  const [error, setError] = useState(null);
  const a = data.data;
  const refresh = () => {
    setExtra((k) => k + 1);
    onChanged();
  };
  return (
    <Dialog open onClose={onClose} size="drawer-lg" title={a ? a.name : 'Customer pricing'} description={a ? `${a.code ? `${a.code} · ` : ''}prices ex VAT` : undefined}>
      {!a ? (
        <ListSkeleton rows={4} />
      ) : (
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <SelectField
              label="Own price list"
              value={a.priceList?.id ?? ''}
              onChange={async (e) => {
                try {
                  await pricingService.setAccountList(a.id, e.target.value || null);
                  toast({ title: 'Price list updated', tone: 'success' });
                  refresh();
                } catch (err) {
                  toast({ title: errorMessage(err), tone: 'danger' });
                }
              }}
              options={[{ value: '', label: a.type === 'TRADE' ? 'None (group or Trade list)' : 'None (group or Retail list)' }, ...(lists.data ?? []).filter((l) => l.kind === 'CUSTOM' && l.isActive).map((l) => ({ value: l.id, label: l.name }))]}
            />
            <DefinitionList columns={1} items={[{ label: 'Customer group', value: a.group ? `${a.group.name}${a.group.priceList ? ` (${a.group.priceList.name})` : ''}` : 'None' }]} />
          </div>
          <div>
            <h3 className="mb-2 text-h5 text-fg">Agreed prices</h3>
            {a.agreedPrices.length ? (
              <ul className="flex flex-col divide-y divide-border">
                {a.agreedPrices.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-2">
                    <span className="flex min-w-0 flex-col">
                      <span className="text-body text-fg">
                        {p.product.name} <span className="font-mono text-meta text-muted">{p.product.sku}</span>
                      </span>
                      <span className="text-meta text-muted">
                        {p.minQuantity > 1 ? `${p.minQuantity}+ at ` : ''}
                        {formatMoney(p.unitPrice.net)} ex VAT{p.validFrom ? ` · from ${formatDate(p.validFrom)}` : ''}
                        {p.validTo ? ` to ${formatDate(p.validTo)}` : ''}
                        {p.note ? ` · ${p.note}` : ''}
                      </span>
                    </span>
                    <span className="flex items-center gap-1">
                      <StatusBadge status={p.status === 'ACTIVE' ? 'ACTIVE' : p.status} />
                      <Button
                        size="icon"
                        variant="ghost"
                        icon={Trash2}
                        aria-label={`Remove agreed price for ${p.product.name}`}
                        onClick={async () => {
                          try {
                            await pricingService.removeAgreed(p.id);
                            refresh();
                          } catch (err) {
                            toast({ title: errorMessage(err), tone: 'danger' });
                          }
                        }}
                      />
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-caption text-muted">No agreed prices.</p>
            )}
          </div>
          <fieldset className="grid gap-3 rounded-md border border-border p-4">
            <legend className="px-1 text-body font-semibold text-fg">Add an agreed price</legend>
            <ProductPicker value={form.productId} onChange={(productId) => setForm((f) => ({ ...f, productId }))} />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <TextField label="From quantity" type="number" min={1} value={form.minQuantity} onChange={(e) => setForm((f) => ({ ...f, minQuantity: e.target.value }))} />
              <TextField label="Unit price ex VAT (£)" inputMode="decimal" value={form.unitPrice} onChange={(e) => setForm((f) => ({ ...f, unitPrice: e.target.value }))} />
              <TextField label="Valid from" type="date" value={form.validFrom} onChange={(e) => setForm((f) => ({ ...f, validFrom: e.target.value }))} hint="Blank: today" />
              <TextField label="Valid to" type="date" value={form.validTo} onChange={(e) => setForm((f) => ({ ...f, validTo: e.target.value }))} hint="Blank: no end" />
            </div>
            <TextField label="Note" value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} />
            {error && (
              <p role="alert" className="text-body text-danger">
                {error}
              </p>
            )}
            <Button
              className="justify-self-start"
              disabled={!form.productId}
              onClick={async () => {
                setError(null);
                try {
                  await pricingService.addAgreed(a.id, { ...form, validFrom: form.validFrom ? new Date(form.validFrom).toISOString() : '', validTo: form.validTo ? new Date(form.validTo).toISOString() : '' });
                  toast({ title: 'Agreed price added', tone: 'success' });
                  setForm({ productId: '', minQuantity: '1', unitPrice: '', validFrom: '', validTo: '', note: '' });
                  refresh();
                } catch (e) {
                  setError(errorMessage(e));
                }
              }}
            >
              Add agreed price
            </Button>
          </fieldset>
        </div>
      )}
    </Dialog>
  );
}
