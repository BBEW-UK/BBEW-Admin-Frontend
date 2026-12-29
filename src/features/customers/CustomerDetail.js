'use client';

import { Ban, Building2, CircleCheck, Clock, Mail, MapPin, MessageSquare, Pencil, Phone, RotateCcw, ShieldOff, ShieldCheck, Tags, UserPlus, X } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { SelectField, TextArea, TextField } from '@/components/ui/Field';
import { ErrorState, Skeleton } from '@/components/ui/States';
import { ApiNotAvailableError, errorMessage, fieldErrors } from '@/lib/api/errors';
import { useAuth } from '@/lib/auth/AuthProvider';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { formatDate, formatDateTime, formatInteger, formatMoney, humanize } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { customersService } from '@/lib/services/customers';

/** Copy for each account status move (POST /status). */
const STATUS_ACTIONS = {
  SUSPENDED: {
    label: 'Suspend account',
    icon: Ban,
    variant: 'secondary',
    reasonLabel: 'Reason (kept in the status history)',
    reasonRequired: true,
    note: 'Members can still see the account but cannot change it. Trade and credit status are not changed.',
  },
  ACTIVE: {
    label: 'Reactivate account',
    icon: RotateCcw,
    variant: 'secondary',
    reasonLabel: 'Note (optional)',
    reasonRequired: false,
    note: 'Members can use the account again.',
  },
  CLOSED: {
    label: 'Close account',
    icon: X,
    variant: 'danger',
    reasonLabel: 'Reason (kept in the status history)',
    reasonRequired: true,
    note: 'Closing is final: a closed account cannot be reopened.',
  },
};

/** Copy for Trade access moves (POST /trade-status). The message is shown to the customer. */
const TRADE_ACTIONS = {
  SUSPENDED: {
    label: 'Suspend Trade access',
    icon: ShieldOff,
    variant: 'secondary',
    reasonLabel: 'Message to the customer',
    reasonRequired: true,
    note: 'The account stays Trade, but Trade access is paused. Its owners are emailed.',
  },
  APPROVED: {
    label: 'Reinstate Trade access',
    icon: ShieldCheck,
    variant: 'secondary',
    reasonLabel: 'Message to the customer (optional)',
    reasonRequired: false,
    note: 'Trade access is restored. Its owners are emailed.',
  },
};

const ROLE_OPTIONS = [
  { value: 'OWNER', label: 'Owner' },
  { value: 'BUYER', label: 'Buyer' },
];

/** The fields the list shows, from a detail response. */
function toSummary(detail) {
  const { allowedStatusChanges: _a, members, addresses: _ad, statusHistory: _h, ...rest } = detail;
  return { ...rest, memberCount: members.length };
}

/**
 * Detail panel for one customer account (GET /admin/customer-accounts/:id), with the
 * actions the signed-in user's permissions allow:
 * - customers:ARCHIVE → suspend, reactivate, close
 * - trade_applications:APPROVE → suspend or reinstate Trade access (Trade accounts)
 * - customers:EDIT → add, change or remove members (Trade accounts that aren't closed)
 */
export function CustomerDetail({ accountId, onClose, onChange, onEdit }) {
  const detail = useResource(
    () => (accountId ? customersService.get(accountId) : Promise.resolve(null)),
    [accountId],
  );
  const account = detail.data?.id === accountId ? detail.data : null;

  function apply(next) {
    detail.setData(next);
    onChange(toSummary(next));
  }

  return (
    <Dialog
      open={Boolean(accountId)}
      onClose={onClose}
      size="lg"
      title={account?.name ?? 'Customer account'}
      description={
        account
          ? `${humanize(account.accountType)} account · created ${formatDate(account.createdAt)}`
          : undefined
      }
    >
      {detail.error ? (
        <ErrorState error={detail.error} onRetry={detail.reload} className="mb-4" />
      ) : !account ? (
        <div role="status" aria-label="Loading" className="flex flex-col gap-3 pb-4">
          <Skeleton className="h-16" />
          <Skeleton className="h-24" />
          <Skeleton className="h-32" />
        </div>
      ) : (
        <AccountBody key={account.id} account={account} onApply={apply} onReload={detail.reload} onChange={onChange} onEdit={onEdit} />
      )}
    </Dialog>
  );
}

/**
 * A customer who has not ordered for longer than they usually do (ADR 0017). Only staff see
 * this and nothing is restricted: it is here so someone gets in touch.
 */
function DormantNotice({ account }) {
  const { averageDays, daysSince, lastOrderAt } = account.dormancy;
  const owner = account.members.find((m) => m.role === 'OWNER') ?? account.members[0];
  const phone = account.addresses.find((a) => a.phone)?.phone;
  const subject = encodeURIComponent('Can we help with your next order?');
  return (
    <section aria-labelledby="account-dormant" className="flex flex-col gap-3 rounded-md border border-border bg-warning-soft p-3">
      <div className="flex gap-3">
        <Clock aria-hidden className="mt-0.5 size-5 shrink-0 text-warning" />
        <div className="min-w-0">
          <h3 id="account-dormant" className="font-sans text-h5 text-fg">
            Dormant customer
          </h3>
          <p className="mt-0.5 text-caption text-muted">
            Usually orders every {averageDays === 1 ? 'day' : `${averageDays} days`}. Last order {formatDate(lastOrderAt)}, {daysSince} days ago. The account works as normal and the customer is not told.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {owner && (
          <Button variant="secondary" size="sm" icon={Mail} href={`mailto:${owner.email}?subject=${subject}`}>
            Email {owner.firstName}
          </Button>
        )}
        {phone && (
          <>
            <Button variant="secondary" size="sm" icon={Phone} href={`tel:${phone.replace(/\s+/g, '')}`}>
              Call
            </Button>
            <Button variant="secondary" size="sm" icon={MessageSquare} href={`sms:${phone.replace(/\s+/g, '')}`}>
              Message
            </Button>
          </>
        )}
      </div>
    </section>
  );
}

function AccountBody({ account, onApply, onReload, onChange, onEdit }) {
  const { can, user } = useAuth();
  const { toast, undoable } = useToast();
  const [action, setAction] = useState(null); // { kind: 'status' | 'trade', to }

  const trade = account.accountType === 'TRADE';
  const tradeMove =
    trade && account.tradeApplicationStatus === 'APPROVED'
      ? 'SUSPENDED'
      : trade && account.tradeApplicationStatus === 'SUSPENDED'
        ? 'APPROVED'
        : null;
  const canArchive = can(PERMISSIONS.CUSTOMERS_ARCHIVE) && account.allowedStatusChanges.length > 0;
  const canTrade = can(PERMISSIONS.TRADE_APPLICATIONS_APPROVE) && tradeMove;
  const canEditMembers = can(PERMISSIONS.CUSTOMERS_EDIT) && trade && account.accountStatus !== 'CLOSED';

  async function changeMemberRole(member, role) {
    try {
      onApply(await customersService.changeMemberRole(account.id, member.userId, role));
      toast({ title: `${member.firstName} is now ${role === 'OWNER' ? 'an owner' : 'a buyer'}`, tone: 'success' });
    } catch (error) {
      toast({ title: 'Role not changed', description: errorMessage(error), tone: 'danger' });
    }
  }

  function removeMember(member) {
    if (account.members.filter((m) => m.role === 'OWNER' && m.userId !== member.userId).length === 0) {
      toast({ title: 'Member not removed', description: 'An account must keep at least one owner.', tone: 'danger' });
      return;
    }
    const without = { ...account, members: account.members.filter((m) => m.userId !== member.userId) };
    onApply(without);
    undoable({
      title: `Removed ${member.firstName} ${member.lastName}`,
      description: account.name,
      onUndo: () => onApply(account),
      onCommit: async () => {
        await customersService.removeMember(account.id, member.userId);
        onChange(toSummary(without));
      },
    });
  }

  return (
    <div className="flex flex-col gap-5 pb-4">
      <section aria-label="Statuses" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Status label="Account type" status={account.accountType} />
        <Status label="Account status" status={account.accountStatus} />
        <Status label="Trade application" status={account.tradeApplicationStatus} />
        <Status label="Credit" status={account.creditStatus} />
      </section>

      {account.dormancy && <DormantNotice account={account} />}

      <div className="flex flex-wrap gap-2">
        {onEdit && can(PERMISSIONS.CUSTOMERS_EDIT) && account.accountStatus !== 'CLOSED' && (
          <Button variant="secondary" icon={Pencil} onClick={() => onEdit(account)}>
            Edit details
          </Button>
        )}
        <Button variant="secondary" icon={Tags} href="/customers/discounts">
          Customer pricing
        </Button>
      </div>

      {account.internalNotes && (
        <section aria-labelledby="account-notes" className="rounded-md border border-border p-3">
          <h3 id="account-notes" className="font-sans text-h5 text-fg">
            Internal notes
          </h3>
          <p className="mt-1 whitespace-pre-line text-caption text-muted">{account.internalNotes}</p>
        </section>
      )}

      {account.company && <CompanyBlock company={account.company} />}

      <ActivityBlock accountId={account.id} />

      {(canArchive || canTrade) && (
        <section aria-labelledby="account-actions" className="flex flex-col gap-3">
          <h3 id="account-actions" className="font-sans text-h5 text-fg">
            Actions
          </h3>
          {action ? (
            <ActionForm
              account={account}
              action={action}
              onCancel={() => setAction(null)}
              onDone={(next, message) => {
                setAction(null);
                if (next) onApply(next);
                else onReload();
                toast({ title: message, tone: 'success' });
              }}
            />
          ) : (
            <div className="flex flex-wrap gap-2">
              {canArchive &&
                account.allowedStatusChanges.map((to) => {
                  const copy = STATUS_ACTIONS[to];
                  const label = to === 'ACTIVE' && account.accountStatus === 'PENDING' ? 'Activate account' : copy.label;
                  return (
                    <Button key={to} size="sm" variant={copy.variant} icon={copy.icon} onClick={() => setAction({ kind: 'status', to })}>
                      {label}
                    </Button>
                  );
                })}
              {canTrade && (
                <Button
                  size="sm"
                  variant="secondary"
                  icon={TRADE_ACTIONS[tradeMove].icon}
                  onClick={() => setAction({ kind: 'trade', to: tradeMove })}
                >
                  {TRADE_ACTIONS[tradeMove].label}
                </Button>
              )}
            </div>
          )}
        </section>
      )}

      <section aria-labelledby="account-members" className="flex flex-col gap-2">
        <h3 id="account-members" className="font-sans text-h5 text-fg">
          Members ({account.members.length})
        </h3>
        <ul className="divide-y divide-border rounded-md border border-border">
          {account.members.map((member) => (
            <li key={member.userId} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <p className="truncate text-body font-semibold text-fg">
                  {member.firstName} {member.lastName}
                </p>
                <p className="truncate text-meta text-muted">
                  {member.email} · joined {formatDate(member.joinedAt)}
                </p>
              </div>
              {canEditMembers ? (
                <div className="flex items-center gap-2">
                  <SelectField
                    label={`Role of ${member.firstName} ${member.lastName}`}
                    hideLabel
                    options={ROLE_OPTIONS}
                    value={member.role}
                    onChange={(e) => changeMemberRole(member, e.target.value)}
                    className="w-32"
                    size="sm"
                  />
                  <button
                    type="button"
                    onClick={() => removeMember(member)}
                    aria-label={`Remove ${member.firstName} ${member.lastName}`}
                    className="grid size-11 shrink-0 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-danger"
                  >
                    <X aria-hidden className="size-4" />
                  </button>
                </div>
              ) : (
                <Badge tone={member.role === 'OWNER' ? 'primary' : 'neutral'}>{humanize(member.role)}</Badge>
              )}
            </li>
          ))}
        </ul>
        {canEditMembers && <AddMemberForm account={account} onAdded={onApply} />}
        {!trade && <p className="text-meta text-subtle">Retail accounts have one member. Members can be added once the account is Trade.</p>}
      </section>

      <section aria-labelledby="account-addresses" className="flex flex-col gap-2">
        <h3 id="account-addresses" className="font-sans text-h5 text-fg">
          Addresses ({account.addresses.length})
        </h3>
        {account.addresses.length === 0 ? (
          <p className="text-caption text-muted">No addresses saved yet.</p>
        ) : (
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {account.addresses.map((address) => (
              <li key={address.id} className="flex gap-3 rounded-md border border-border p-3 text-body">
                <MapPin aria-hidden className="mt-0.5 size-4 shrink-0 text-subtle" />
                <div className="min-w-0">
                  <p className="font-semibold text-fg">{address.label ?? address.contactName}</p>
                  <p className="text-muted">
                    {[address.companyName, address.line1, address.line2, address.townCity, address.county, address.postcode]
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                  {address.phone && <p className="text-muted">{address.phone}</p>}
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {address.isDefaultBilling && <Badge tone="info">Default billing</Badge>}
                    {address.isDefaultDelivery && <Badge tone="info">Default delivery</Badge>}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="account-history" className="flex flex-col gap-2">
        <h3 id="account-history" className="font-sans text-h5 text-fg">
          Status history
        </h3>
        {account.statusHistory.length === 0 ? (
          <p className="text-caption text-muted">The status has not been changed.</p>
        ) : (
          <ol className="flex flex-col gap-2">
            {account.statusHistory.map((change) => (
              <li key={change.id} className="rounded-md border border-border p-3 text-body">
                <div className="flex flex-wrap items-center gap-1.5">
                  <StatusBadge status={change.fromStatus} />
                  <span aria-label="to" className="text-subtle">
                    →
                  </span>
                  <StatusBadge status={change.toStatus} />
                  <span className="ml-auto text-meta text-subtle">
                    {formatDateTime(change.changedAt)}
                    {change.changedById === user?.id && ' · by you'}
                  </span>
                </div>
                {change.reason && <p className="mt-2 text-fg">{change.reason}</p>}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

function Status({ label, status }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-meta text-muted">{label}</span>
      <StatusBadge status={status} className="self-start" />
    </div>
  );
}

/** Commercial 360 (designs 26 and 36): spend, balance, open work and recent orders. */
function ActivityBlock({ accountId }) {
  const activity = useResource(() => customersService.activity(accountId), [accountId]);
  const a = activity.data;
  if (activity.error instanceof ApiNotAvailableError) return null;
  if (activity.error) return <ErrorState error={activity.error} onRetry={activity.reload} />;
  if (!a) return <Skeleton className="h-40" />;
  const stats = [
    { label: 'Orders', value: formatInteger(a.orderCount), detail: a.lastOrderAt ? `Last ${formatDate(a.lastOrderAt)}` : 'No orders yet' },
    { label: 'Spend inc VAT', value: formatMoney(a.spend), detail: a.averageOrder ? `Average ${formatMoney(a.averageOrder)}` : a.spend == null ? 'Arrives with order totals' : '—' },
    { label: 'Outstanding', value: formatMoney(a.outstanding), detail: a.overdueCount == null ? 'Arrives with invoices' : a.overdueCount ? `${a.overdueCount} overdue` : 'Nothing overdue', tone: a.overdueCount ? 'text-danger' : 'text-muted' },
    {
      label: 'Open work',
      value: formatInteger([a.openQuotations, a.openReturns, a.openTickets].reduce((sum, n) => sum + (n ?? 0), 0)),
      detail: [`${a.openQuotations} quotes`, a.openReturns != null && `${a.openReturns} returns`, a.openTickets != null && `${a.openTickets} tickets`].filter(Boolean).join(' · '),
    },
  ];
  return (
    <section aria-labelledby="account-activity" className="flex flex-col gap-3">
      <h3 id="account-activity" className="font-sans text-h5 text-fg">
        Activity
      </h3>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((x) => (
          <div key={x.label} className="rounded-md border border-border p-3">
            <dt className="text-meta text-muted">{x.label}</dt>
            <dd className="mt-1 font-sans text-body tabular-nums text-fg">{x.value}</dd>
            <dd className={`mt-0.5 text-meta ${x.tone ?? 'text-muted'}`}>{x.detail}</dd>
          </div>
        ))}
      </dl>
      {a.recentOrders.length > 0 && (
        <ul className="flex flex-col divide-y divide-border rounded-md border border-border">
          {a.recentOrders.map((o) => (
            <li key={o.id}>
              <Link href={`/orders/view?id=${o.id}`} className="flex min-h-11 items-center justify-between gap-3 px-3 py-2 text-body hover:bg-surface-2">
                <span className="flex flex-col">
                  <span className="font-mono text-meta text-fg">{o.orderNumber}</span>
                  <span className="text-meta text-muted">{formatDate(o.placedAt)}</span>
                </span>
                <span className="flex items-center gap-2">
                  <StatusBadge status={o.status} />
                  <span className="tabular-nums text-fg">{formatMoney(o.totalIncVat)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function CompanyBlock({ company }) {
  return (
    <section aria-labelledby="account-company" className="rounded-md border border-border bg-surface-2 p-3">
      <h3 id="account-company" className="flex items-center gap-2 font-sans text-h5 text-fg">
        <Building2 aria-hidden className="size-4 text-muted" />
        Company
      </h3>
      <dl className="mt-2 grid grid-cols-1 gap-x-4 gap-y-2 text-body sm:grid-cols-2">
        <Item label="Legal name">{company.legalName}</Item>
        <Item label="Trading name">{company.tradingName ?? '—'}</Item>
        <Item label="Company number">{company.companyNumber ?? '—'}</Item>
        <Item label="VAT number">{company.vatNumber ?? '—'}</Item>
      </dl>
    </section>
  );
}

function Item({ label, children }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-meta text-muted">{label}</dt>
      <dd className="text-fg">{children}</dd>
    </div>
  );
}

/** Inline confirm step for a status or Trade access change, with its reason. */
function ActionForm({ account, action, onCancel, onDone }) {
  const copy = action.kind === 'status' ? STATUS_ACTIONS[action.to] : TRADE_ACTIONS[action.to];
  const [reason, setReason] = useState('');
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (copy.reasonRequired && !reason.trim()) {
      setError('Required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (action.kind === 'status') {
        const next = await customersService.changeStatus(account.id, { status: action.to, reason: reason.trim() });
        onDone(next, `${account.name}: ${humanize(action.to).toLowerCase()}`);
      } else {
        await customersService.changeTradeStatus(account.id, { status: action.to, reason: reason.trim() });
        onDone(null, action.to === 'SUSPENDED' ? 'Trade access suspended' : 'Trade access reinstated');
      }
    } catch (err) {
      setError(fieldErrors(err).reason ?? errorMessage(err));
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-md border border-border bg-surface-2 p-3" noValidate>
      <p className="text-body text-fg">
        <span className="font-semibold">{copy.label}.</span> {copy.note}
      </p>
      <TextArea
        label={copy.reasonLabel}
        value={reason}
        onChange={(e) => {
          setReason(e.target.value);
          setError(null);
        }}
        error={error}
        maxLength={500}
        data-autofocus
      />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" variant={copy.variant === 'danger' ? 'danger' : 'primary'} icon={CircleCheck} loading={saving}>
          {copy.label}
        </Button>
      </div>
    </form>
  );
}

function AddMemberForm({ account, onAdded }) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('BUYER');
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid email address.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      onAdded(await customersService.addMember(account.id, { email: email.trim(), role }));
      toast({ title: `Added ${email.trim()}`, tone: 'success' });
      setEmail('');
      setRole('BUYER');
      setOpen(false);
    } catch (err) {
      setError(fieldErrors(err).email ?? errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  if (!open) {
    return (
      <Button variant="secondary" size="sm" icon={UserPlus} onClick={() => setOpen(true)} className="self-start">
        Add member
      </Button>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3 rounded-md border border-border bg-surface-2 p-3">
      <TextField
        label="Email of a registered customer"
        type="email"
        autoComplete="off"
        value={email}
        onChange={(e) => {
          setEmail(e.target.value);
          setError(null);
        }}
        error={error}
        hint="They need a storefront account first."
        data-autofocus
      />
      <SelectField label="Role" options={ROLE_OPTIONS} value={role} onChange={(e) => setRole(e.target.value)} />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={() => setOpen(false)} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" icon={UserPlus} loading={saving}>
          Add member
        </Button>
      </div>
    </form>
  );
}
