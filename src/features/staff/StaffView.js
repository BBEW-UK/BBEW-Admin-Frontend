'use client';

import { Mail, Plus, Send, ShieldPlus, UserCog, X } from 'lucide-react';
import { LayoutGroup, motion } from 'motion/react';
import { useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { SelectField, TextField } from '@/components/ui/Field';
import { KpiGrid } from '@/components/ui/KpiCards';
import { EmptyState, ErrorState, ListSkeleton, LoadMore } from '@/components/ui/States';
import { errorMessage, fieldErrors } from '@/lib/api/errors';
import { useAuth } from '@/lib/auth/AuthProvider';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { cn } from '@/lib/cn';
import { formatDate, formatInteger, formatPercent, initials } from '@/lib/format';
import { usePagedResource } from '@/lib/hooks/usePagedResource';
import { useResource } from '@/lib/hooks/useResource';
import { spring } from '@/lib/motion';
import { rolesService, staffService } from '@/lib/services/administration';

/** End of the chosen day (local time) as ISO, for a temporary role grant. */
function endOfDay(date) {
  return date ? new Date(`${date}T23:59:59`).toISOString() : null;
}

/** Whether an ISO time has passed. Event handlers only. */
const KPI_CARDS = [
  { id: 'total', label: 'Total staff', value: (d) => d.total, caption: (d) => `${formatInteger(d.withRoles)} hold an active role` },
  {
    id: 'active',
    label: 'Active staff',
    value: (d) => d.active,
    caption: (d) => `${formatPercent(d.active, d.total)} of staff`,
    captionTone: 'success',
  },
  { id: 'suspended', label: 'Suspended staff', value: (d) => d.suspended, caption: () => 'Sign-in disabled' },
  {
    id: 'invited',
    label: 'Pending invitations',
    value: (d) => d.invited,
    caption: () => 'Not accepted yet',
    captionTone: 'warning',
  },
  { id: 'recent', label: 'Recently added', value: (d) => d.addedLast30Days, caption: () => 'Last 30 days' },
  {
    id: 'mfa',
    label: 'MFA enabled',
    value: (d) => d.mfaEnabled,
    caption: (d) => `${formatPercent(d.mfaEnabled, d.active)} of active staff`,
  },
];

function isPast(iso) {
  return Date.parse(iso) <= Date.now();
}

/**
 * Staff users and their roles (GET /admin/staff, 25 per page). Inviting needs
 * staff:CREATE; granting and removing roles needs staff:EDIT. Nobody can change their own
 * roles, and the API refuses grants of permissions the granter doesn't hold.
 */
export function StaffView() {
  const { can, user } = useAuth();
  const { toast } = useToast();
  const canInvite = can(PERMISSIONS.STAFF_CREATE);
  const canEdit = can(PERMISSIONS.STAFF_EDIT);
  const canViewRoles = can(PERMISSIONS.ROLES_VIEW);

  const staff = usePagedResource((cursor) => staffService.list({ cursor }), []);
  const roles = useResource(() => (canViewRoles ? rolesService.list() : Promise.resolve(null)), [canViewRoles]);
  const [inviting, setInviting] = useState(false);
  const [managingId, setManagingId] = useState(null);
  const managing = staff.items?.find((m) => m.user.id === managingId) ?? null;

  // Recount after invitations and role changes.
  const stamp = (staff.items ?? []).map((m) => `${m.user.id}${m.user.invitationPending}${m.roles.length}`).join();
  const kpis = useResource(() => staffService.summary(), [stamp]);

  function upsert(member) {
    staff.setItems((items) =>
      items.some((m) => m.user.id === member.user.id)
        ? items.map((m) => (m.user.id === member.user.id ? member : m))
        : [member, ...items],
    );
  }

  async function resend(member) {
    try {
      await staffService.resendInvitation(member.user.id);
      toast({ title: `Invitation sent again to ${member.user.email}`, tone: 'success' });
    } catch (error) {
      toast({ title: 'Invitation not sent', description: errorMessage(error), tone: 'danger' });
    }
  }

  return (
    <>
      <PageHeader
        title="Staff"
        description="People who can sign in to this admin panel, and the roles they hold."
        actions={
          canInvite && (
            <Button icon={Plus} onClick={() => setInviting(true)}>
              Invite staff
            </Button>
          )
        }
      />

      <KpiGrid label="Staff summary" columns={6} cards={KPI_CARDS} data={kpis.data} error={kpis.error} onRetry={kpis.reload} />

      {staff.error ? (
        <ErrorState error={staff.error} onRetry={staff.reload} />
      ) : !staff.items || staff.loading ? (
        <ListSkeleton rows={5} />
      ) : staff.items.length === 0 ? (
        <EmptyState icon={UserCog} title="No staff yet" />
      ) : (
        <>
          <LayoutGroup>
            <ul className="grid grid-cols-1 gap-2">
              {staff.items.map((member) => (
                <motion.li key={member.user.id} layout transition={spring.layout}>
                  <StaffRow
                    member={member}
                    isMe={member.user.id === user?.id}
                    canInvite={canInvite}
                    canEdit={canEdit}
                    onResend={() => resend(member)}
                    onManage={() => setManagingId(member.user.id)}
                  />
                </motion.li>
              ))}
            </ul>
          </LayoutGroup>
          <LoadMore hasMore={staff.hasMore} loading={staff.loadingMore} error={staff.loadMoreError} onLoadMore={staff.loadMore} />
        </>
      )}

      <InviteDialog
        open={inviting}
        roles={roles}
        canViewRoles={canViewRoles}
        onClose={() => setInviting(false)}
        onInvited={({ member, created }) => {
          upsert(member);
          setInviting(false);
          toast({
            title: created ? `Invitation sent to ${member.user.email}` : `${member.user.firstName} already had an account`,
            description: created ? 'The link is valid for 72 hours.' : 'The roles were added and they have been told by email.',
            tone: 'success',
          });
        }}
      />

      <ManageRolesDialog
        member={managing}
        roles={roles}
        canViewRoles={canViewRoles}
        onClose={() => setManagingId(null)}
        onChange={upsert}
      />
    </>
  );
}

function StaffRow({ member, isMe, canInvite, canEdit, onResend, onManage }) {
  const { user } = member;
  return (
    <article className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 shadow-card sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-2 text-body font-medium text-fg">
          {initials(user.firstName, user.lastName)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-body font-medium text-fg">
            {user.firstName} {user.lastName}
            {isMe && <span className="font-normal text-muted"> (you)</span>}
          </p>
          <p className="truncate text-meta text-muted">{user.email}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {member.isOwner && <Badge tone="primary">Owner</Badge>}
            {user.invitationPending && <Badge tone="warning">Invitation pending</Badge>}
            {user.disabled && <Badge tone="danger">Disabled</Badge>}
            {member.roles
              .filter((r) => r.templateKey !== 'owner' || !r.active)
              .map((role) => (
                <RoleChip key={role.id} role={role} />
              ))}
            {member.roles.length === 0 && <span className="text-meta text-subtle">No roles</span>}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 sm:justify-end">
        {canInvite && user.invitationPending && (
          <Button size="sm" variant="secondary" icon={Send} onClick={onResend}>
            Resend invitation
          </Button>
        )}
        {canEdit && !isMe && (
          <Button size="sm" variant="secondary" icon={ShieldPlus} onClick={onManage}>
            Manage roles
          </Button>
        )}
      </div>
    </article>
  );
}

function RoleChip({ role, className }) {
  const label = !role.active
    ? `${role.name} · expired`
    : role.expiresAt
      ? `${role.name} · until ${formatDate(role.expiresAt)}`
      : role.name;
  return (
    <Badge tone={!role.active ? 'danger' : role.expiresAt ? 'info' : 'neutral'} className={className}>
      {label}
    </Badge>
  );
}

/** Role list for a picker; the Owner role first. */
function roleOptions(roles) {
  return [...(roles ?? [])].sort((a, b) => Number(b.isOwner) - Number(a.isOwner) || a.name.localeCompare(b.name));
}

function RolesUnavailable({ roles, canViewRoles }) {
  if (!canViewRoles) {
    return (
      <p className="rounded-md border border-border bg-surface-2 p-3 text-caption text-muted">
        Choosing roles needs the “View roles” permission. Ask an owner to grant it.
      </p>
    );
  }
  if (roles.error) return <ErrorState error={roles.error} onRetry={roles.reload} />;
  return <ListSkeleton rows={2} />;
}

function InviteDialog({ open, roles, canViewRoles, onClose, onInvited }) {
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', roleIds: [], until: '' });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const list = roleOptions(roles.data);

  // Start empty every time it opens.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setForm({ firstName: '', lastName: '', email: '', roleIds: [], until: '' });
      setErrors({});
    }
  }

  const set = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setErrors((x) => ({ ...x, [key]: null, form: null }));
  };

  function toggleRole(id) {
    setForm((f) => ({ ...f, roleIds: f.roleIds.includes(id) ? f.roleIds.filter((r) => r !== id) : [...f.roleIds, id] }));
    setErrors((x) => ({ ...x, roles: null, form: null }));
  }

  async function submit(event) {
    event.preventDefault();
    const next = {};
    if (!form.firstName.trim()) next.firstName = 'Required.';
    if (!form.lastName.trim()) next.lastName = 'Required.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) next.email = 'Enter a valid email address.';
    if (form.roleIds.length === 0) next.roles = 'Choose at least one role.';
    const expiresAt = endOfDay(form.until);
    if (expiresAt && isPast(expiresAt)) next.until = 'Choose a date in the future.';
    if (expiresAt && list.some((r) => r.isOwner && form.roleIds.includes(r.id))) {
      next.until = 'The Owner role cannot be temporary.';
    }
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      const result = await staffService.invite({
        email: form.email.trim(),
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        roles: form.roleIds.map((roleId) => ({ roleId, expiresAt })),
      });
      onInvited(result);
    } catch (error) {
      setErrors({ ...fieldErrors(error), form: errorMessage(error) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={() => !saving && onClose()}
      size="lg"
      title="Invite staff"
      description="They get an email with a link to set their password. If the email already has an account, the roles are added to it."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="invite-staff" icon={Mail} loading={saving} disabled={!roles.data}>
            Send invitation
          </Button>
        </>
      }
    >
      <form id="invite-staff" onSubmit={submit} noValidate className="flex flex-col gap-4 pb-2">
        {errors.form && (
          <p role="alert" className="rounded-md border border-danger/40 bg-danger-soft px-3 py-2.5 text-body text-fg">
            {errors.form}
          </p>
        )}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField label="First name" autoComplete="off" value={form.firstName} onChange={set('firstName')} error={errors.firstName} data-autofocus />
          <TextField label="Last name" autoComplete="off" value={form.lastName} onChange={set('lastName')} error={errors.lastName} />
        </div>
        <TextField label="Work email" type="email" autoComplete="off" value={form.email} onChange={set('email')} error={errors.email} />

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 text-label font-medium text-fg">Roles</legend>
          {roles.data ? (
            <RoleChecklist roles={list} selected={form.roleIds} onToggle={toggleRole} />
          ) : (
            <RolesUnavailable roles={roles} canViewRoles={canViewRoles} />
          )}
          {errors.roles && <p className="text-body font-medium text-danger">{errors.roles}</p>}
        </fieldset>

        <TextField
          label="Access ends on (optional)"
          type="date"
          value={form.until}
          onChange={set('until')}
          error={errors.until}
          hint="Leave empty for permanent access. Applies to every role chosen above."
        />
      </form>
    </Dialog>
  );
}

function RoleChecklist({ roles, selected, onToggle }) {
  return (
    <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {roles.map((role) => {
        const checked = selected.includes(role.id);
        return (
          <li key={role.id}>
            <label
              className={cn(
                'flex min-h-11 cursor-pointer items-start gap-3 rounded-md border p-3 transition-colors',
                checked ? 'border-primary bg-primary-soft' : 'border-border hover:bg-surface-2',
              )}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => onToggle(role.id)}
                className="mt-0.5 size-4 shrink-0 accent-fg"
              />
              <span className="min-w-0">
                <span className="block text-body font-medium text-fg">{role.name}</span>
                <span className="block text-meta text-muted">
                  {role.isOwner ? 'Every permission' : `${role.permissions.length} ${role.permissions.length === 1 ? 'permission' : 'permissions'}`}
                </span>
              </span>
            </label>
          </li>
        );
      })}
    </ul>
  );
}

function ManageRolesDialog({ member, roles, canViewRoles, onClose, onChange }) {
  const { toast, undoable } = useToast();
  const [roleId, setRoleId] = useState('');
  const [until, setUntil] = useState('');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  // Reset the form when another person is opened.
  const [lastId, setLastId] = useState(member?.user.id ?? null);
  if ((member?.user.id ?? null) !== lastId) {
    setLastId(member?.user.id ?? null);
    setRoleId('');
    setUntil('');
    setErrors({});
  }

  const held = new Set(member?.roles.filter((r) => r.active).map((r) => r.id));
  const grantable = roleOptions(roles.data).filter((r) => !held.has(r.id));

  async function grant(event) {
    event.preventDefault();
    const next = {};
    if (!roleId) next.roleId = 'Choose a role.';
    const expiresAt = endOfDay(until);
    if (expiresAt && isPast(expiresAt)) next.until = 'Choose a date in the future.';
    if (expiresAt && grantable.find((r) => r.id === roleId)?.isOwner) next.until = 'The Owner role cannot be temporary.';
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      const updated = await staffService.grantRole(member.user.id, { roleId, expiresAt });
      onChange(updated);
      setRoleId('');
      setUntil('');
      toast({ title: `Role granted to ${member.user.firstName}`, tone: 'success' });
    } catch (error) {
      setErrors({ form: errorMessage(error) });
    } finally {
      setSaving(false);
    }
  }

  function remove(role) {
    const before = member;
    const after = {
      ...member,
      roles: member.roles.filter((r) => r.id !== role.id),
      isOwner: member.roles.some((r) => r.id !== role.id && r.templateKey === 'owner' && r.active),
    };
    onChange(after);
    undoable({
      title: `Removed ${role.name}`,
      description: `${member.user.firstName} ${member.user.lastName}`,
      onUndo: () => onChange(before),
      onCommit: () => staffService.removeRole(member.user.id, role.id),
    });
  }

  return (
    <Dialog
      open={Boolean(member)}
      onClose={() => !saving && onClose()}
      title={member ? `Roles of ${member.user.firstName} ${member.user.lastName}` : 'Roles'}
      description="Changes apply on their next request. Removing their last role ends their admin access."
    >
      {member && (
        <div className="flex flex-col gap-4 pb-4">
          {errors.form && (
            <p role="alert" className="rounded-md border border-danger/40 bg-danger-soft px-3 py-2.5 text-body text-fg">
              {errors.form}
            </p>
          )}
          {member.roles.length === 0 ? (
            <p className="text-caption text-muted">No roles. They can&rsquo;t sign in to the admin panel.</p>
          ) : (
            <ul className="divide-y divide-border rounded-md border border-border">
              {member.roles.map((role) => (
                <li key={role.id} className="flex items-center gap-3 py-1 pr-1 pl-3">
                  <div className="min-w-0 flex-1">
                    <RoleChip role={role} />
                    <p className="mt-1 text-meta text-subtle">Granted {formatDate(role.grantedAt)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => remove(role)}
                    aria-label={`Remove ${role.name}`}
                    className="grid size-11 shrink-0 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-danger"
                  >
                    <X aria-hidden className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {roles.data ? (
            grantable.length > 0 && (
              <form onSubmit={grant} noValidate className="flex flex-col gap-3 rounded-md border border-border bg-surface-2 p-3">
                <SelectField
                  label="Grant a role"
                  options={[{ value: '', label: 'Choose a role…', disabled: true }, ...grantable.map((r) => ({ value: r.id, label: r.name }))]}
                  value={roleId}
                  onChange={(e) => {
                    setRoleId(e.target.value);
                    setErrors({});
                  }}
                  error={errors.roleId}
                />
                <TextField
                  label="Until (optional)"
                  type="date"
                  value={until}
                  onChange={(e) => {
                    setUntil(e.target.value);
                    setErrors({});
                  }}
                  error={errors.until}
                />
                <Button type="submit" icon={ShieldPlus} loading={saving} className="self-end">
                  Grant role
                </Button>
              </form>
            )
          ) : (
            <RolesUnavailable roles={roles} canViewRoles={canViewRoles} />
          )}
        </div>
      )}
    </Dialog>
  );
}
