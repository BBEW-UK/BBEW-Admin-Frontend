'use client';

import { Building2, ChevronRight, Plus, Search, UserRound, Users } from 'lucide-react';
import { LayoutGroup, motion } from 'motion/react';
import { useSearchParams } from 'next/navigation';
import { useLayoutEffect, useState } from 'react';

import { PageHeader } from '@/components/layout/PageHeader';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { SelectField, TextField } from '@/components/ui/Field';
import { KpiGrid } from '@/components/ui/KpiCards';
import { SlidePanels } from '@/components/ui/SlidePanels';
import { EmptyState, ErrorState, ListSkeleton, LoadMore } from '@/components/ui/States';
import { Tabs } from '@/components/ui/Tabs';
import { formatDate, formatInteger, formatPercent, humanize } from '@/lib/format';
import { useDebouncedValue } from '@/lib/hooks/useDebouncedValue';
import { usePagedResource } from '@/lib/hooks/usePagedResource';
import { useResource } from '@/lib/hooks/useResource';
import { spring } from '@/lib/motion';
import { ACCOUNT_STATUSES, customersService } from '@/lib/services/customers';

import { CustomerDetail } from './CustomerDetail';
import { CustomerExportButton, CustomerFormDialog } from './CustomerForm';

const TYPES = [
  { value: 'ALL', label: 'All accounts' },
  { value: 'TRADE', label: 'Trade' },
  { value: 'RETAIL', label: 'Retail' },
];

const all = (label) => ({ value: 'ALL', label });
const options = (values) => values.map((value) => ({ value, label: humanize(value) }));

/** Account status tabs, like the Orders status tabs. */
const STATUS_TABS = [{ value: 'ALL', label: 'All' }, ...options(ACCOUNT_STATUSES)];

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
];

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const NO_FILTERS = { accountStatus: 'ALL', tradeApplicationStatus: 'ALL', creditStatus: 'ALL' };

/**
 * Customer accounts, newest first, 25 per page (GET /admin/customer-accounts).
 * The search box looks for part of the account name, or the exact email of a member.
 * Selecting an account opens its detail with members, addresses, history and actions.
 */
export function CustomersView() {
  const [type, setType] = useState('ALL');
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState(NO_FILTERS);
  // `?open=<account id>` opens an account's detail directly (links from support tickets).
  const initialOpen = useSearchParams().get('open');
  const [openId, setOpenId] = useState(initialOpen);
  const [adding, setAdding] = useState(null); // null | 'RETAIL' | 'TRADE'
  const [editing, setEditing] = useState(null); // the account being edited
  useLayoutEffect(
    () => () => {
      setAdding(null);
      setEditing(null);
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
    [type, term, filters.accountStatus, filters.tradeApplicationStatus, filters.creditStatus],
  );

  const filtered = term || Object.values(filters).some((v) => v !== 'ALL');

  // Recount when a loaded account changes status (e.g. suspended from the detail panel).
  const stamp = (accounts.items ?? []).map((a) => a.accountStatus).join();
  const kpis = useResource(() => customersService.summary(), [stamp]);

  // Status tab counts under the other filters (null in live mode: the API has no totals).
  const counts = useResource(
    () =>
      customersService.statusCounts({
        accountType: type,
        q: byEmail ? undefined : term || undefined,
        memberEmail: byEmail ? term : undefined,
        tradeApplicationStatus: filters.tradeApplicationStatus,
        creditStatus: filters.creditStatus,
      }),
    [type, term, filters.tradeApplicationStatus, filters.creditStatus, stamp],
  );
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
      tone: 'accent',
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
      caption: (d) => `${formatPercent(d.active, d.total)} of all accounts`,
      captionTone: 'success',
      onSelect: () => showStatus('ACTIVE'),
      selected: filters.accountStatus === 'ACTIVE',
    },
    {
      id: 'dormant',
      label: 'Dormant customers',
      tone: 'accent',
      value: (d) => d.dormant,
      caption: (d) => `${formatInteger(d.dormantOverdue)} overdue > 15 days`,
      captionTone: 'warning',
    },
    {
      id: 'suspended',
      label: 'Suspended',
      value: (d) => d.suspended,
      badge: (d) => ({ text: `${formatInteger(d.suspendedLast30Days)} this month`, tone: 'danger' }),
      caption: (d) => `${formatPercent(d.suspended, d.total)} restricted`,
      onSelect: () => showStatus('SUSPENDED'),
      selected: filters.accountStatus === 'SUSPENDED',
    },
    {
      id: 'discounts',
      label: 'With discounts',
      tone: 'signature',
      value: (d) => d.withDiscounts,
      badge: (d) => ({ text: `${formatPercent(d.withDiscounts, d.total)} adoption`, tone: 'primary' }),
      caption: () => 'Personalised pricing active',
    },
  ];

  /** Keep the list in step with changes made in the detail panel. */
  function onAccountChange(summary) {
    accounts.setItems((items) => items.map((a) => (a.id === summary.id ? { ...a, ...summary } : a)));
  }

  return (
    <>
      <PageHeader
        title="Customers"
        description="Account type, account status, trade approval and credit are independent."
        actions={
          <>
            <CustomerExportButton
              query={{ accountType: type, q: byEmail ? undefined : term || undefined, memberEmail: byEmail ? term : undefined, ...filters }}
            />
            <Button variant="secondary" icon={Building2} onClick={() => setAdding('TRADE')}>
              Add trade account
            </Button>
            <Button icon={Plus} onClick={() => setAdding('RETAIL')}>
              Add customer
            </Button>
          </>
        }
      />

      <KpiGrid label="Customer summary" columns={6} cards={kpiCards} data={kpis.data} error={kpis.error} onRetry={kpis.reload} />

      <div className="mb-4 flex flex-col gap-3">
        <TextField
          aria-label="Search customers"
          type="search"
          icon={Search}
          placeholder="Search by account name or exact member email"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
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
        <Tabs tabs={TYPES} value={type} onChange={setType} ariaLabel="Account type" />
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
            <LayoutGroup>
              <ul className="grid grid-cols-1 gap-2 xl:grid-cols-2">
                {accounts.items.map((account) => (
                  <motion.li key={account.id} layout transition={spring.layout}>
                    <CustomerRow account={account} onOpen={() => setOpenId(account.id)} />
                  </motion.li>
                ))}
              </ul>
            </LayoutGroup>
            <LoadMore
              hasMore={accounts.hasMore}
              loading={accounts.loadingMore}
              error={accounts.loadMoreError}
              onLoadMore={accounts.loadMore}
            />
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
      {(adding || editing) && (
        <CustomerFormDialog
          key={editing?.id ?? adding}
          account={editing}
          accountType={adding}
          onClose={() => {
            if (editing) setOpenId(editing.id);
            setAdding(null);
            setEditing(null);
          }}
          onSaved={(account) => {
            setAdding(null);
            setEditing(null);
            if (editing) onAccountChange(account);
            else accounts.reload();
            setOpenId(account.id);
          }}
        />
      )}
    </>
  );
}

function CustomerRow({ account, onOpen }) {
  const trade = account.accountType === 'TRADE';
  const Icon = trade ? Building2 : UserRound;
  const subtitle = trade
    ? [account.company?.legalName, account.company?.companyNumber && `Co. ${account.company.companyNumber}`].filter(Boolean).join(' · ')
    : `Retail customer since ${formatDate(account.createdAt)}`;

  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full items-center gap-3 rounded-lg border border-border bg-surface p-4 text-left shadow-card transition-[border-color,transform] duration-100 ease-out hover:border-border-strong active:scale-[0.99]"
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-2 text-muted">
        <Icon aria-hidden className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-body font-medium text-fg">{account.name}</span>
        <span className="block truncate text-meta text-muted">{subtitle}</span>
        <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <StatusBadge status={account.accountType} />
          {account.accountStatus !== 'ACTIVE' && <StatusBadge status={account.accountStatus} />}
          {account.tradeApplicationStatus !== 'NOT_APPLIED' && account.tradeApplicationStatus !== 'APPROVED' && (
            <StatusBadge status={account.tradeApplicationStatus} label={`Trade: ${humanize(account.tradeApplicationStatus).toLowerCase()}`} />
          )}
          <span className="text-meta text-subtle">
            {formatInteger(account.memberCount)} {account.memberCount === 1 ? 'member' : 'members'}
          </span>
        </span>
      </span>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-subtle" />
    </button>
  );
}
