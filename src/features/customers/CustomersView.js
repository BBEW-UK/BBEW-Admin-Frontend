'use client';

import { ArrowUpRight, Ban, Building2, Mail, RotateCcw, Search, UserRound, Users, X } from 'lucide-react';
import { LayoutGroup, motion } from 'motion/react';
import { useSearchParams } from 'next/navigation';
import { useLayoutEffect, useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import { ActionDialog, useDialogs } from '@/components/screens/ActionDialog';
import { toastBulkResult } from '@/components/screens/bulk';
import { money } from '@/components/screens/cells';
import { Avatar } from '@/components/ui/Avatar';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { DataTable } from '@/components/ui/DataTable';
import { SelectField, TextField } from '@/components/ui/Field';
import { KpiGrid } from '@/components/ui/KpiCards';
import { SelectionBar } from '@/components/ui/ListToolbar';
import { SlidePanels } from '@/components/ui/SlidePanels';
import { Pagination } from '@/components/ui/Pagination';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/States';
import { Tabs } from '@/components/ui/Tabs';
import { ViewToggle } from '@/components/ui/ViewToggle';
import { useAuth } from '@/lib/auth/AuthProvider';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { cn } from '@/lib/cn';
import { formatInteger, formatMoney, formatMoneyShort, humanize } from '@/lib/format';
import { useDebouncedValue } from '@/lib/hooks/useDebouncedValue';
import { usePagedResource } from '@/lib/hooks/usePagedResource';
import { useCursorPages } from '@/lib/hooks/usePages';
import { useResource } from '@/lib/hooks/useResource';
import { spring } from '@/lib/motion';
import { ACCOUNT_STATUSES, CUSTOMER_FEATURES, STATUS_TRANSITIONS, customersService } from '@/lib/services/customers';

import { accountReference, tradeStatusLabel } from './accountLabels';
import { CustomerDetail } from './CustomerDetail';
import { CustomerExportButton, CustomerFormDialog } from './CustomerForm';

const TYPES = [
  { value: 'ALL', label: 'All accounts' },
  { value: 'TRADE', label: 'Trade' },
  { value: 'RETAIL', label: 'Retail' },
];

/** Status colours on the status tabs, matching the account status badges. */
const STATUS_TONES = { ACTIVE: 'success', PENDING: 'warning', SUSPENDED: 'danger', CLOSED: 'neutral' };

const all = (label) => ({ value: 'ALL', label });
const options = (values) => values.map((value) => ({ value, label: humanize(value) }));

/** Account status tabs, like the Orders status tabs. */
const STATUS_TABS = [{ value: 'ALL', label: 'All' }, ...options(ACCOUNT_STATUSES).map((t) => ({ ...t, tone: STATUS_TONES[t.value] }))];

const FILTERS = [
  {
    key: 'tradeApplicationStatus',
    label: 'Trade application',
    options: [
      all('Any trade application'),
      ...options(['NOT_APPLIED', 'PENDING', 'MORE_INFORMATION_REQUIRED', 'APPROVED', 'REJECTED', 'SUSPENDED']),
    ],
  },
  {
    key: 'creditStatus',
    label: 'Credit',
    options: [all('Any credit status'), ...options(['NOT_REQUESTED', 'PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED'])],
  },
  // Dormancy needs order history per account, which the accounts API has not got yet.
  ...(CUSTOMER_FEATURES.dormancy
    ? [{ key: 'activity', label: 'Ordering', options: [all('Any ordering'), { value: 'DORMANT', label: 'Dormant' }] }]
    : []),
];

/** What can be done to several accounts at once; one reason or note covers them all. */
const BULK_ACTIONS = [
  { status: 'SUSPENDED', label: 'Suspend', icon: Ban, done: 'suspended', noteLabel: 'Reason (kept in each status history)', noteRequired: true, note: 'Members can still see their account but cannot order or change it.', applies: (a) => STATUS_TRANSITIONS[a.accountStatus].includes('SUSPENDED') },
  { status: 'ACTIVE', label: 'Reactivate', icon: RotateCcw, done: 'reactivated', noteLabel: 'Note (optional)', noteRequired: false, note: 'Members can use their account again.', applies: (a) => a.accountStatus === 'SUSPENDED' },
  { status: 'CLOSED', label: 'Close', icon: X, tone: 'danger', done: 'closed', noteLabel: 'Reason (kept in each status history)', noteRequired: true, note: 'Closing is final: a closed account cannot be reopened.', applies: (a) => STATUS_TRANSITIONS[a.accountStatus].includes('CLOSED') },
];

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const SEARCH_LABEL = CUSTOMER_FEATURES.codes ? 'Search name, account number or email' : 'Search name or exact member email';

const COLUMNS = [
  { key: 'account', header: 'Account', primary: true, cell: (a) => <AccountName account={a} /> },
  { key: 'type', header: 'Type', cell: (a) => <AccountType type={a.accountType} /> },
  { key: 'status', header: 'Status', cell: (a) => <Statuses account={a} /> },
  // Null in live mode: the accounts API has no order figures yet.
  { key: 'orders', header: 'Orders', align: 'right', cell: (a) => <Figure>{orderCount(a)}</Figure> },
  { key: 'spend', header: 'Total spend', align: 'right', cell: (a) => money(a.totalSpend) },
];

const orderCount = (account) => (typeof account.orderCount === 'number' ? formatInteger(account.orderCount) : '—');

const NO_FILTERS = { accountStatus: 'ALL', tradeApplicationStatus: 'ALL', creditStatus: 'ALL', activity: 'ALL' };

/**
 * Customer accounts, newest first (GET /admin/customer-accounts), as a table or cards
 * (client admin review, ADR 0016). The search box looks for part of the account name (and
 * the account number in mock mode), or the exact email of a member.
 *
 * Selecting an account opens its detail with members, addresses, history and actions. Ticked
 * accounts (kept across pages) can be suspended, reactivated or closed together.
 */
export function CustomersView() {
  const { can } = useAuth();
  const { toast } = useToast();
  const dialogs = useDialogs();
  const [selected, setSelected] = useState(() => new Set());
  const [type, setType] = useState('ALL');
  const params = useSearchParams();
  // `?q=` starts with a search (links from revenue).
  const [search, setSearch] = useState(params.get('q') ?? '');
  const [view, setView] = useState('list');
  const [filters, setFilters] = useState(NO_FILTERS);
  // `?open=<account id>` opens an account's detail directly (links from support tickets).
  const [openId, setOpenId] = useState(params.get('open'));
  const [editing, setEditing] = useState(null); // the account being edited
  useLayoutEffect(
    () => () => {
      setEditing(null);
      setSelected(new Set());
    },
    [],
  );
  const term = useDebouncedValue(search.trim(), 350);
  const typeIndex = TYPES.findIndex((t) => t.value === type);
  const statusIndex = STATUS_TABS.findIndex((t) => t.value === filters.accountStatus);
  const byEmail = EMAIL.test(term);

  const accounts = usePagedResource(
    (cursor) =>
      customersService.list({
        accountType: type,
        q: byEmail ? undefined : term || undefined,
        memberEmail: byEmail ? term : undefined,
        ...filters,
        cursor,
      }),
    [type, term, filters.accountStatus, filters.tradeApplicationStatus, filters.creditStatus, filters.activity],
  );

  const filtered = term || Object.values(filters).some((v) => v !== 'ALL');

  // Recount when a loaded account changes status (e.g. suspended from its detail).
  const stamp = (accounts.items ?? []).map((a) => a.accountStatus).join();

  // Status tab counts under the other filters (null in live mode: the API has no totals).
  const counts = useResource(
    () =>
      customersService.statusCounts({
        accountType: type,
        q: byEmail ? undefined : term || undefined,
        memberEmail: byEmail ? term : undefined,
        tradeApplicationStatus: filters.tradeApplicationStatus,
        creditStatus: filters.creditStatus,
        activity: filters.activity,
      }),
    [type, term, filters.tradeApplicationStatus, filters.creditStatus, filters.activity, stamp],
  );
  const kpis = useResource(() => customersService.summary(), [stamp]);
  const typeCounts = useResource(
    () =>
      customersService.typeCounts({
        q: byEmail ? undefined : term || undefined,
        memberEmail: byEmail ? term : undefined,
        tradeApplicationStatus: filters.tradeApplicationStatus,
        creditStatus: filters.creditStatus,
        activity: filters.activity,
      }),
    [term, filters.tradeApplicationStatus, filters.creditStatus, filters.activity, stamp],
  );
  const pages = useCursorPages(accounts, {
    resetKey: JSON.stringify([type, term, filters, view]),
    total: counts.data?.[filters.accountStatus],
    // Cards sit three to a row.
    size: view === 'cards' ? 9 : undefined,
  });
  const typeTabs = TYPES.map((tab) => ({ ...tab, count: typeCounts.data?.[tab.value] }));
  const statusTabs = STATUS_TABS.map((tab) => ({ ...tab, count: counts.data?.[tab.value] }));

  const showStatusTab = (status) => setFilters((f) => ({ ...f, accountStatus: status }));

  /** KPI cards filter the list by account status; selecting the active card again clears it. */
  function showStatus(status) {
    setType('ALL');
    setSearch('');
    setFilters({ ...NO_FILTERS, accountStatus: status && filters.accountStatus !== status ? status : 'ALL' });
  }

  const kpiCards = [
    {
      id: 'total',
      label: 'Total customers',
      value: (d) => d.total,
      caption: (d) => `${formatInteger(d.newLast30Days)} joined in the last 30 days`,
      onSelect: () => showStatus(null),
    },
    {
      id: 'new',
      label: 'New customers',
      value: (d) => d.newLast30Days,
      caption: () => 'Last 30 days',
    },
    {
      id: 'active',
      label: 'Active customers',
      value: (d) => d.active,
      caption: () => 'Can order',
      captionTone: 'success',
      onSelect: () => showStatus('ACTIVE'),
      selected: filters.accountStatus === 'ACTIVE',
    },
    {
      id: 'dormant',
      label: 'Dormant customers',
      value: (d) => d.dormant,
      caption: () => 'Late for their usual order',
      captionTone: 'warning',
      onSelect: () => {
        setType('ALL');
        setSearch('');
        setFilters({ ...NO_FILTERS, activity: filters.activity === 'DORMANT' ? 'ALL' : 'DORMANT' });
      },
      selected: filters.activity === 'DORMANT',
    },
    {
      id: 'suspended',
      label: 'Suspended',
      value: (d) => d.suspended,
      badge: (d) => ({ text: `${formatInteger(d.suspendedLast30Days)} this month`, tone: 'danger' }),
      caption: () => 'Cannot order',
      onSelect: () => showStatus('SUSPENDED'),
      selected: filters.accountStatus === 'SUSPENDED',
    },
    {
      id: 'discounts',
      label: 'With discounts',
      value: (d) => d.withDiscounts,
      caption: () => 'Personalised pricing active',
    },
  ];

  const chosen = (accounts.items ?? []).filter((a) => selected.has(a.id));
  const canChangeStatus = can(PERMISSIONS.CUSTOMERS_ARCHIVE);
  const clearSelection = () => setSelected(new Set());
  const toggle = (id) =>
    setSelected((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  // Accounts that no longer match the search or filters must not be changed unseen.
  const listKey = JSON.stringify([type, term, filters]);
  const [selectionKey, setSelectionKey] = useState(listKey);
  if (listKey !== selectionKey) {
    setSelectionKey(listKey);
    clearSelection();
  }

  /** Keep the list in step with changes made in the detail panel. */
  function onAccountChange(summary) {
    accounts.setItems((items) => items.map((a) => (a.id === summary.id ? { ...a, ...summary } : a)));
  }

  return (
    <>
      <PageHeader
        title="Customers"
        description="Account type, account status, trade approval and credit are independent."
        actions={<CustomerExportButton query={{ accountType: type, q: byEmail ? undefined : term || undefined, memberEmail: byEmail ? term : undefined, ...filters }} />}
      />

      <KpiGrid label="Customer summary" columns={6} cards={kpiCards} data={kpis.data} error={kpis.error} onRetry={kpis.reload} />

      <Tabs tabs={typeTabs} value={type} onChange={setType} ariaLabel="Account type" className="mb-3" />

      <div className="mb-3 flex flex-wrap gap-2">
        <TextField
          aria-label={SEARCH_LABEL}
          type="search"
          icon={Search}
          placeholder={SEARCH_LABEL}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="min-w-0 flex-1 basis-48"
        />
        <ViewToggle value={view} onChange={setView} className="lg:order-last" />
        <div className={cn('grid w-full grid-cols-2 gap-2', FILTERS.length > 2 ? 'sm:grid-cols-3 lg:w-[34rem]' : 'lg:w-96 xl:w-[27rem]')}>
          {FILTERS.map((filter) => (
            <SelectField
              key={filter.key}
              label={filter.label}
              hideLabel
              options={filter.options}
              value={filters[filter.key]}
              onChange={(e) => setFilters((f) => ({ ...f, [filter.key]: e.target.value }))}
            />
          ))}
        </div>
      </div>

      <Tabs
        tabs={statusTabs}
        value={filters.accountStatus}
        onChange={showStatusTab}
        variant="underline"
        ariaLabel="Account status"
        idBase="customers"
        fullWidth
        className="mb-4"
      />

      <SelectionBar count={chosen.length} onClear={clearSelection}>
        <Button variant="secondary" size="sm" icon={Mail} href={`/campaigns/new?accounts=${chosen.map((a) => a.id).join(',')}`}>
          Email
        </Button>
        {canChangeStatus &&
          BULK_ACTIONS.map((action) => {
            const count = chosen.filter(action.applies).length;
            return (
              <Button key={action.status} variant={action.tone === 'danger' ? 'danger' : 'secondary'} size="sm" icon={action.icon} disabled={!count} onClick={() => dialogs.open(action.status)}>
                {action.label}
                {count > 0 && count < chosen.length ? ` (${count})` : ''}
              </Button>
            );
          })}
      </SelectionBar>

      {/* Slides with the status tabs; within a status, with the type tabs. */}
      <SlidePanels
        index={statusIndex * TYPES.length + typeIndex}
        panelKey={`${filters.accountStatus}-${type}`}
        id="customers-panel"
        labelledBy={`customers-tab-${filters.accountStatus}`}
      >
        {accounts.error ? (
          <ErrorState error={accounts.error} onRetry={accounts.reload} />
        ) : !accounts.items || accounts.loading ? (
          <ListSkeleton rows={6} />
        ) : accounts.items.length === 0 ? (
          <EmptyState
            icon={Users}
            title={filtered ? 'No accounts match' : 'No customers yet'}
            description={filtered ? 'Try another name, or clear the filters.' : 'Accounts appear here when people register on the storefront.'}
          />
        ) : (
          <>
            <div id="customers-list" className="scroll-mt-32">
              {view === 'cards' ? (
                <LayoutGroup>
                  <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
                    {pages.rows.map((account) => (
                      <motion.li key={account.id} layout transition={spring.layout}>
                        <AccountCard account={account} onOpen={() => setOpenId(account.id)} selected={selected.has(account.id)} onToggle={() => toggle(account.id)} />
                      </motion.li>
                    ))}
                  </ul>
                </LayoutGroup>
              ) : (
                <DataTable
                  caption="Customer accounts"
                  columns={COLUMNS}
                  rows={pages.rows}
                  onRowOpen={(account) => setOpenId(account.id)}
                  selectable
                  selected={selected}
                  onSelectedChange={setSelected}
                  minWidth="44rem"
                />
              )}
            </div>
            <Pagination {...pages.pagination} label="Customers" controls="customers-list" />
          </>
        )}
      </SlidePanels>

      <CustomerDetail
        accountId={openId}
        onClose={() => setOpenId(null)}
        onChange={onAccountChange}
        onEdit={(account) => {
          // One dialog at a time: the form replaces the detail and hands back to it.
          setOpenId(null);
          setEditing(account);
        }}
      />
      {editing && (
        <CustomerFormDialog
          key={editing.id}
          account={editing}
          onClose={() => {
            setOpenId(editing.id);
            setEditing(null);
          }}
          onSaved={(account) => {
            setEditing(null);
            onAccountChange(account);
            setOpenId(account.id);
          }}
        />
      )}
      {BULK_ACTIONS.map((action) => (
        <BulkStatusDialog
          key={action.status}
          action={action}
          open={dialogs.is(action.status)}
          onClose={dialogs.close}
          accounts={chosen}
          onDone={(result) => {
            toastBulkResult(toast, result, { one: 'account', many: 'accounts', done: action.done });
            clearSelection();
            accounts.reload();
          }}
        />
      ))}
    </>
  );
}

/** One reason or note for every ticked account the change applies to; the rest are named as skipped. */
function BulkStatusDialog({ action, open, onClose, accounts, onDone }) {
  const targets = accounts.filter(action.applies);
  const skipped = accounts.length - targets.length;
  const label = `${action.label} ${targets.length} ${targets.length === 1 ? 'account' : 'accounts'}`;
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title={label}
      description={action.note}
      confirmLabel={label}
      tone={action.tone}
      noteLabel={action.noteLabel}
      noteRequired={action.noteRequired}
      onConfirm={async ({ note }) => onDone(await customersService.bulkChangeStatus({ ids: targets.map((a) => a.id), status: action.status, reason: note }))}
    >
      <ul className="max-h-48 divide-y divide-border overflow-y-auto rounded-md border border-border text-body">
        {targets.map((a) => (
          <li key={a.id} className="flex items-center justify-between gap-3 px-3 py-2">
            <span className="min-w-0 truncate text-fg">{a.name}</span>
            <StatusBadge status={a.accountStatus} />
          </li>
        ))}
      </ul>
      {skipped > 0 && (
        <p className="text-caption text-muted">
          {skipped} other selected {skipped === 1 ? 'account is' : 'accounts are'} left as {skipped === 1 ? 'it is' : 'they are'}: this change does not apply to {skipped === 1 ? 'its' : 'their'} status.
        </p>
      )}
    </ActionDialog>
  );
}

function AccountName({ account }) {
  return (
    <span className="flex items-center gap-3">
      <Avatar name={account.name} seed={account.id} />
      <span className="min-w-0">
        <span className="block break-words">{account.name}</span>
        <span className="block text-meta text-muted">{accountReference(account)}</span>
      </span>
    </span>
  );
}

function AccountType({ type }) {
  const Icon = type === 'TRADE' ? Building2 : UserRound;
  return (
    <span className="inline-flex items-center gap-2">
      <Icon aria-hidden className="size-4 shrink-0 text-muted" />
      {humanize(type)}
    </span>
  );
}

/** Account status, then the Trade application when it needs a word: two separate statuses. */
function Statuses({ account }) {
  const trade = tradeStatusLabel(account);
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <StatusBadge status={account.accountStatus} />
      {trade && <StatusBadge status={account.tradeApplicationStatus} label={trade} />}
      {account.dormancy && <Badge tone="warning">Dormant</Badge>}
    </span>
  );
}

const Figure = ({ children }) => <span className="font-display text-amount tabular-nums">{children}</span>;

function AccountCard({ account, onOpen, selected, onToggle }) {
  return (
    <div className="relative h-full">
    <Checkbox aria-label={`Select ${account.name}`} checked={selected} onChange={onToggle} className="absolute top-4 left-1 z-10 sm:top-5 sm:left-2" />
    <button
      type="button"
      onClick={onOpen}
      className="group flex h-full w-full flex-col rounded-lg border border-border bg-surface p-4 text-left shadow-card transition-[border-color,transform] duration-100 ease-out hover:border-border-strong active:scale-[0.99] motion-reduce:transform-none sm:p-5"
    >
      <span className="flex w-full items-start gap-3 pl-8">
        <Avatar name={account.name} seed={account.id} size="lg" />
        <span className="flex min-h-14 min-w-0 flex-1 items-center">
          <Statuses account={account} />
        </span>
        <ArrowUpRight aria-hidden className="size-[18px] shrink-0 text-muted transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 motion-reduce:transform-none" />
      </span>
      <span className="mt-3 block font-display text-section break-words text-fg">{account.name}</span>
      <span className="mt-0.5 block text-meta text-muted">
        {humanize(account.accountType)} account · {accountReference(account)}
      </span>
      <span className="mt-auto block w-full pt-4">
        <span className="flex justify-between gap-3 border-t border-border pt-3">
          <span>
            <span className="block text-meta text-muted">Orders</span>
            <span className="block font-display text-section text-fg tabular-nums">{orderCount(account)}</span>
          </span>
          <span className="text-right">
            <span className="block text-meta text-muted">Total spend</span>
            <span className="block font-display text-section text-fg tabular-nums" title={formatMoney(account.totalSpend)}>{formatMoneyShort(account.totalSpend)}</span>
          </span>
        </span>
      </span>
    </button>
    </div>
  );
}
