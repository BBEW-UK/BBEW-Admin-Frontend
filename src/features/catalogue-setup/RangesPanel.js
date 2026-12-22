'use client';

import { Building2, Lock, Plus, Search, Users, X } from 'lucide-react';
import { useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { TextArea, TextField } from '@/components/ui/Field';
import { KpiGrid } from '@/components/ui/KpiCards';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/States';
import { Spinner } from '@/components/ui/Spinner';
import { errorMessage } from '@/lib/api/errors';
import { useAuth } from '@/lib/auth/AuthProvider';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { cn } from '@/lib/cn';
import { formatInteger } from '@/lib/format';
import { useDebouncedValue } from '@/lib/hooks/useDebouncedValue';
import { useResource } from '@/lib/hooks/useResource';
import { taxonomyService } from '@/lib/services/catalogue';
import { customersService } from '@/lib/services/customers';

import { FormError, RowActions, Toolbar, iconButton, optional, saveErrors } from './shared';

const byName = (a, b) => a.name.localeCompare(b.name);
const plural = (n, one, many) => `${formatInteger(n)} ${n === 1 ? one : many}`;

const largest = (ranges) => ranges.reduce((best, r) => (!best || r.productCount > best.productCount ? r : best), null);

const KPI_CARDS = [
  { id: 'total', label: 'Total ranges', value: (d) => d.length, caption: () => 'Groups of accounts' },
  {
    id: 'accounts',
    label: 'Account assignments',
    value: (d) => d.reduce((sum, r) => sum + r.accountCount, 0),
    caption: () => 'Accounts given access',
  },
  {
    id: 'products',
    label: 'Restricted products',
    value: (d) => d.reduce((sum, r) => sum + r.productCount, 0),
    caption: () => 'Shown only to range accounts',
  },
  {
    id: 'no-accounts',
    label: 'Without accounts',
    value: (d) => d.filter((r) => r.accountCount === 0).length,
    caption: () => 'Nobody can see their products',
    captionTone: 'warning',
  },
  { id: 'no-products', label: 'Without products', value: (d) => d.filter((r) => r.productCount === 0).length, caption: () => 'Empty ranges' },
  {
    id: 'largest',
    label: 'Largest range',
    value: (d) => largest(d)?.name ?? 'None',
    caption: (d) => (largest(d) ? `${formatInteger(largest(d).productCount)} products` : 'No ranges yet'),
  },
];

/**
 * Restricted ranges: products with visibility "Restricted range" are shown only to the
 * customer accounts in their range (while the account is active).
 */
export function RangesPanel() {
  const { can } = useAuth();
  const { toast, undoable } = useToast();
  const canEdit = can(PERMISSIONS.CATALOGUE_EDIT);
  const canDelete = can(PERMISSIONS.CATALOGUE_DELETE);
  const ranges = useResource(() => taxonomyService.listRanges(), []);
  const [editing, setEditing] = useState(null);
  const [accountsFor, setAccountsFor] = useState(null);

  function upsert(range) {
    ranges.setData((list) => [...(list ?? []).filter((r) => r.id !== range.id), range].sort(byName));
  }

  function remove(range) {
    if (range.productCount) {
      toast({ title: `${range.name} is in use`, description: `${range.productCount} products are restricted to it. Change their visibility first.`, tone: 'info' });
      return;
    }
    const before = ranges.data;
    ranges.setData((list) => list.filter((r) => r.id !== range.id));
    undoable({
      title: `Deleted ${range.name}`,
      onUndo: () => ranges.setData(before),
      onCommit: () => taxonomyService.deleteRange(range.id),
    });
  }

  return (
    <>
      {!ranges.error && <KpiGrid label="Restricted range summary" columns={6} cards={KPI_CARDS} data={ranges.data} />}
      <Toolbar addLabel="Add range" onAdd={canEdit ? () => setEditing({}) : null} />
      {ranges.error ? (
        <ErrorState error={ranges.error} onRetry={ranges.reload} />
      ) : !ranges.data ? (
        <ListSkeleton rows={3} />
      ) : ranges.data.length === 0 ? (
        <EmptyState
          icon={Lock}
          title="No restricted ranges"
          description="A range is a named group of customer accounts. Products restricted to it are shown only to those accounts."
        />
      ) : (
        <ul className="grid grid-cols-1 gap-2 lg:grid-cols-2">
          {ranges.data.map((range) => (
            <li key={range.id} className="flex items-center gap-2 rounded-lg border border-border bg-surface py-1 pr-1 pl-3 shadow-card">
              <div className="min-w-0 flex-1 py-1.5">
                <p className="truncate text-body font-medium text-fg">{range.name}</p>
                <p className="truncate text-meta text-muted">
                  {plural(range.accountCount, 'account', 'accounts')} · {plural(range.productCount, 'product', 'products')}
                  {range.description && ` · ${range.description}`}
                </p>
              </div>
              <RowActions name={range.name} onEdit={canEdit ? () => setEditing(range) : null} onDelete={canDelete ? () => remove(range) : null}>
                <button type="button" className={iconButton} onClick={() => setAccountsFor(range)} aria-label={`Accounts in ${range.name}`} title="Accounts">
                  <Users aria-hidden className="size-4" />
                </button>
              </RowActions>
            </li>
          ))}
        </ul>
      )}

      <RangeDialog
        range={editing}
        onClose={() => setEditing(null)}
        onSaved={(saved, created) => {
          upsert(saved);
          setEditing(null);
          toast({ title: created ? `Added ${saved.name}` : `Saved ${saved.name}`, tone: 'success' });
          if (created) setAccountsFor(saved);
        }}
      />
      <AccountsDialog
        range={accountsFor}
        canEdit={canEdit}
        onClose={() => setAccountsFor(null)}
        onChange={(detail) => upsert({ ...detail, accounts: undefined })}
      />
    </>
  );
}

function RangeDialog({ range, onClose, onSaved }) {
  const editing = Boolean(range?.id);
  const [form, setForm] = useState({ name: '', description: '' });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const [lastId, setLastId] = useState(undefined);
  const id = range ? (range.id ?? 'new') : null;
  if (id !== lastId) {
    setLastId(id);
    if (range) {
      setForm({ name: range.name ?? '', description: range.description ?? '' });
      setErrors({});
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (!form.name.trim()) {
      setErrors({ name: 'Required.' });
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        const body = {};
        if (form.name.trim() !== range.name) body.name = form.name.trim();
        if (optional(form.description) !== range.description) body.description = optional(form.description);
        if (!Object.keys(body).length) {
          onClose();
          return;
        }
        onSaved(await taxonomyService.updateRange(range.id, body), false);
      } else {
        onSaved(await taxonomyService.createRange({ name: form.name.trim(), description: optional(form.description) }), true);
      }
    } catch (error) {
      setErrors(saveErrors(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={Boolean(range)}
      onClose={() => !saving && onClose()}
      title={editing ? `Edit ${range.name}` : 'Add restricted range'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="range-form" loading={saving}>
            {editing ? 'Save' : 'Add range'}
          </Button>
        </>
      }
    >
      <form id="range-form" onSubmit={submit} noValidate className="flex flex-col gap-4 pb-2">
        <FormError message={errors.form} />
        <TextField
          label="Name"
          value={form.name}
          maxLength={120}
          error={errors.name}
          placeholder="e.g. Contractor exclusives"
          onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          data-autofocus
        />
        <TextArea label="Description (optional)" value={form.description} maxLength={500} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
      </form>
    </Dialog>
  );
}

/** The customer accounts in a range. Finding accounts to add needs customers:VIEW. */
function AccountsDialog({ range, canEdit, onClose, onChange }) {
  const { can } = useAuth();
  const { toast } = useToast();
  const canFind = can(PERMISSIONS.CUSTOMERS_VIEW);
  const detail = useResource(() => (range ? taxonomyService.getRange(range.id) : Promise.resolve(null)), [range?.id ?? '']);
  const [busyId, setBusyId] = useState(null);
  const [search, setSearch] = useState('');
  const term = useDebouncedValue(search.trim(), 300);
  const found = useResource(
    () => (range && canEdit && canFind && term.length >= 2 ? customersService.list({ q: term, limit: 8 }) : Promise.resolve(null)),
    [range?.id ?? '', term],
  );

  const [lastId, setLastId] = useState(null);
  if ((range?.id ?? null) !== lastId) {
    setLastId(range?.id ?? null);
    setSearch('');
  }

  const current = detail.data?.id === range?.id ? detail.data : null;
  const inRange = new Set(current?.accounts.map((a) => a.id));

  async function change(accountId, add) {
    setBusyId(accountId);
    try {
      const updated = add ? await taxonomyService.addRangeAccount(range.id, accountId) : await taxonomyService.removeRangeAccount(range.id, accountId);
      detail.setData(updated);
      onChange(updated);
    } catch (error) {
      toast({ title: add ? 'Account not added' : 'Account not removed', description: errorMessage(error), tone: 'danger' });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Dialog
      open={Boolean(range)}
      onClose={onClose}
      size="lg"
      title={range ? `Accounts in ${range.name}` : 'Accounts'}
      description="Members of these accounts see and can buy the range's products while the account is active."
    >
      {detail.error ? (
        <ErrorState error={detail.error} onRetry={detail.reload} />
      ) : !current ? (
        <ListSkeleton rows={2} />
      ) : (
        <div className="flex flex-col gap-4 pb-4">
          {current.accounts.length === 0 ? (
            <p className="text-caption text-muted">No accounts yet.</p>
          ) : (
            <ul className="divide-y divide-border rounded-md border border-border">
              {current.accounts.map((account) => (
                <li key={account.id} className="flex items-center gap-3 py-1 pr-1 pl-3">
                  <Building2 aria-hidden className="size-4 shrink-0 text-subtle" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body text-fg">{account.name}</span>
                    <span className="mt-0.5 flex flex-wrap gap-1.5">
                      <StatusBadge status={account.accountType} />
                      {account.accountStatus !== 'ACTIVE' && <StatusBadge status={account.accountStatus} />}
                    </span>
                  </span>
                  {canEdit && (
                    <button
                      type="button"
                      className={cn(iconButton, 'hover:text-danger')}
                      disabled={busyId === account.id}
                      onClick={() => change(account.id, false)}
                      aria-label={`Remove ${account.name} from the range`}
                    >
                      {busyId === account.id ? <Spinner className="size-4" /> : <X aria-hidden className="size-4" />}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          {canEdit &&
            (canFind ? (
              <div className="flex flex-col gap-2 rounded-md border border-border bg-surface-2 p-3">
                <TextField
                  label="Add an account"
                  type="search"
                  icon={Search}
                  placeholder="Search by account name"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                {term.length >= 2 &&
                  (found.loading ? (
                    <p className="flex items-center gap-2 text-caption text-muted">
                      <Spinner className="size-4" /> Searching…
                    </p>
                  ) : found.error ? (
                    <p className="text-body text-danger">{errorMessage(found.error)}</p>
                  ) : (found.data?.items ?? []).length === 0 ? (
                    <p className="text-caption text-muted">No accounts match.</p>
                  ) : (
                    <ul className="divide-y divide-border rounded-md border border-border bg-surface">
                      {found.data.items.map((account) => (
                        <li key={account.id} className="flex items-center gap-2 py-1 pr-1 pl-3">
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-body text-fg">{account.name}</span>
                            <span className="block text-meta text-muted">{account.company?.legalName ?? 'Retail account'}</span>
                          </span>
                          {inRange.has(account.id) ? (
                            <span className="px-3 text-meta text-muted">In range</span>
                          ) : (
                            <Button size="sm" variant="secondary" icon={Plus} loading={busyId === account.id} onClick={() => change(account.id, true)}>
                              Add
                            </Button>
                          )}
                        </li>
                      ))}
                    </ul>
                  ))}
              </div>
            ) : (
              <p className="rounded-md border border-border bg-surface-2 p-3 text-caption text-muted">
                Finding accounts to add needs the “View customer accounts” permission.
              </p>
            ))}
        </div>
      )}
    </Dialog>
  );
}
