'use client';

import { KeyRound, Lock, Pencil, Plus, Trash2 } from 'lucide-react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { useMemo, useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { TextArea, TextField } from '@/components/ui/Field';
import { KpiGrid } from '@/components/ui/KpiCards';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/States';
import { errorMessage, fieldErrors } from '@/lib/api/errors';
import { useAuth } from '@/lib/auth/AuthProvider';
import { PERMISSIONS, hasPermission } from '@/lib/auth/permissions';
import { cn } from '@/lib/cn';
import { formatInteger, formatPercent, humanize } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { spring } from '@/lib/motion';
import { rolesService, staffService } from '@/lib/services/administration';

/** Display names for permission resources; anything new falls back to humanize(). */
const RESOURCE_LABELS = {
  customers: 'Customer accounts',
  trade_applications: 'Trade applications',
  staff: 'Staff',
  roles: 'Roles & permissions',
  catalogue: 'Catalogue',
  catalogue_imports: 'Catalogue CSV imports',
  orders: 'Orders',
  orders_settings: 'Delivery charge',
  order_alerts: 'New order emails',
  quotes: 'Quotes',
  quote_alerts: 'Quote emails',
  carts: 'Abandoned baskets',
  inventory: 'Inventory',
  inventory_settings: 'Warehouses & thresholds',
  inventory_alerts: 'Low-stock emails',
  pricing: 'Pricing',
  promotions: 'Promotions & coupons',
  pricing_costs: 'Cost prices & margins',
};

/** Column order for actions (the backend's PermissionAction order). */
const ACTION_ORDER = ['VIEW', 'CREATE', 'EDIT', 'SUBMIT', 'APPROVE', 'PUBLISH', 'ARCHIVE', 'DELETE', 'EXPORT'];

function groupCatalogue(catalogue) {
  const groups = new Map();
  for (const permission of catalogue) {
    if (!groups.has(permission.resource)) groups.set(permission.resource, []);
    groups.get(permission.resource).push(permission);
  }
  return [...groups.entries()].map(([resource, permissions]) => ({
    resource,
    label: RESOURCE_LABELS[resource] ?? humanize(resource),
    permissions: permissions.sort((a, b) => ACTION_ORDER.indexOf(a.action) - ACTION_ORDER.indexOf(b.action)),
  }));
}

/**
 * Roles and what each one may do (GET /admin/roles, GET /admin/permissions).
 * Owner holds every permission and cannot be changed. Template roles (Supervisor,
 * Sales / Account, Product / Content) keep their names and can't be deleted, but their
 * permissions can be set. Custom roles can be deleted once nobody holds them.
 */
export function RolesView() {
  const { can, refreshAccess } = useAuth();
  const { toast, undoable } = useToast();
  const roles = useResource(() => rolesService.list(), []);
  const catalogue = useResource(() => rolesService.permissions(), []);
  const [editing, setEditing] = useState(null); // role | 'new'

  // KPI row: role counts from the list; staff figures need staff:VIEW.
  const canViewStaff = can(PERMISSIONS.STAFF_VIEW);
  const staffKpis = useResource(() => (canViewStaff ? staffService.summary() : Promise.resolve(null)), [canViewStaff]);
  const roleCounts = useMemo(() => {
    if (!roles.data) return undefined;
    const custom = roles.data.filter((r) => !r.isTemplate);
    return {
      total: roles.data.length,
      templates: roles.data.length - custom.length,
      custom: custom.length,
      unusedCustom: custom.filter((r) => r.assignedUserCount === 0).length,
    };
  }, [roles.data]);
  const staffSettled = staffKpis.data !== undefined || Boolean(staffKpis.error);
  const kpiData = roleCounts && staffSettled ? { ...roleCounts, staff: staffKpis.data ?? null } : undefined;
  const needsStaff = canViewStaff ? undefined : 'Needs Staff access';
  const kpiCards = [
    {
      id: 'total',
      label: 'Total roles',
      value: (d) => d.total,
      caption: (d) => `${formatInteger(d.templates)} template · ${formatInteger(d.custom)} custom`,
    },
    {
      id: 'assigned',
      label: 'Assigned staff',
      value: (d) => d.staff?.withRoles ?? null,
      caption: () => 'View the staff directory',
      href: canViewStaff ? '/staff' : undefined,
      unavailable: needsStaff,
    },
    {
      id: 'active',
      label: 'Active staff',
      value: (d) => d.staff?.active ?? null,
      caption: (d) =>
        d.staff.mfaEnabled === null ? 'Can sign in' : `${formatPercent(d.staff.mfaEnabled, d.staff.active)} MFA verified`,
      captionTone: 'success',
      unavailable: needsStaff,
    },
    {
      id: 'suspended',
      label: 'Suspended staff',
      value: (d) => d.staff?.suspended ?? null,
      caption: () => 'Access locked',
      unavailable: needsStaff,
    },
    {
      id: 'custom',
      label: 'Custom roles',
      value: (d) => d.custom,
      caption: (d) => `${formatInteger(d.custom - d.unusedCustom)} in use · ${formatInteger(d.unusedCustom)} unused`,
    },
    {
      id: 'requests',
      label: 'Pending access requests',
      value: (d) => d.staff?.pendingAccessRequests ?? null,
      caption: () => 'Waiting for an owner',
      captionTone: 'warning',
    },
  ];

  const sorted = useMemo(
    () =>
      [...(roles.data ?? [])].sort(
        (a, b) => Number(b.isOwner) - Number(a.isOwner) || Number(b.isTemplate) - Number(a.isTemplate) || a.name.localeCompare(b.name),
      ),
    [roles.data],
  );

  function saved(role, isNew) {
    roles.setData((list) => (isNew ? [...list, role] : list.map((r) => (r.id === role.id ? role : r))));
    setEditing(null);
    toast({ title: isNew ? `Created ${role.name}` : `Saved ${role.name}`, tone: 'success' });
    // The signed-in user may hold this role: re-read what they can do.
    refreshAccess();
  }

  function remove(role) {
    const index = roles.data.findIndex((r) => r.id === role.id);
    roles.setData((list) => list.filter((r) => r.id !== role.id));
    undoable({
      title: `Deleted ${role.name}`,
      onUndo: () =>
        roles.setData((list) => {
          if (list.some((r) => r.id === role.id)) return list;
          const next = [...list];
          next.splice(Math.min(index, next.length), 0, role);
          return next;
        }),
      onCommit: () => rolesService.remove(role.id),
    });
  }

  const error = roles.error ?? catalogue.error;

  return (
    <>
      <PageHeader
        title="Roles & permissions"
        description="What each role may do. Staff get access through the roles they hold."
        actions={
          can(PERMISSIONS.ROLES_CREATE) && (
            <Button icon={Plus} onClick={() => setEditing('new')} disabled={!catalogue.data}>
              New role
            </Button>
          )
        }
      />

      {!error && <KpiGrid label="Roles summary" columns={6} cards={kpiCards} data={kpiData} />}

      {error ? (
        <ErrorState error={error} onRetry={() => (roles.error ? roles.reload() : catalogue.reload())} />
      ) : !roles.data ? (
        <div role="status" aria-label="Loading" className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-40" />
          ))}
        </div>
      ) : sorted.length === 0 ? (
        <EmptyState icon={KeyRound} title="No roles" />
      ) : (
        <LayoutGroup>
          <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <AnimatePresence initial={false}>
              {sorted.map((role) => (
                <motion.li
                  key={role.id}
                  layout
                  transition={spring.layout}
                  exit={{ opacity: 0, scale: 0.96 }}
                >
                  <RoleCard
                    role={role}
                    total={catalogue.data?.length}
                    canEdit={can(PERMISSIONS.ROLES_EDIT)}
                    canDelete={can(PERMISSIONS.ROLES_DELETE)}
                    onEdit={() => setEditing(role)}
                    onDelete={() => remove(role)}
                  />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </LayoutGroup>
      )}

      <RoleEditor
        role={editing}
        catalogue={catalogue.data ?? []}
        onClose={() => setEditing(null)}
        onSaved={saved}
      />
    </>
  );
}

function RoleCard({ role, total, canEdit, canDelete, onEdit, onDelete }) {
  const editable = canEdit && !role.isOwner;
  const deletable = canDelete && !role.isTemplate && role.assignedUserCount === 0;
  const count = role.isOwner ? 'Every permission' : `${formatInteger(role.permissions.length)}${total ? ` of ${total}` : ''} permissions`;

  return (
    <article className="flex h-full flex-col gap-3 rounded-lg border border-border bg-surface p-4 shadow-card">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-md bg-surface-2 text-fg">
          {role.isOwner ? <Lock aria-hidden className="size-5" /> : <KeyRound aria-hidden className="size-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-sans text-h5 font-medium text-fg">{role.name}</h2>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {role.isOwner ? (
              <Badge tone="primary">Owner</Badge>
            ) : role.isTemplate ? (
              <Badge tone="info">Template</Badge>
            ) : (
              <Badge>Custom</Badge>
            )}
            <Badge>{count}</Badge>
            <Badge>
              {formatInteger(role.assignedUserCount)} {role.assignedUserCount === 1 ? 'person' : 'people'}
            </Badge>
          </div>
        </div>
      </div>
      {role.description && <p className="text-caption text-muted">{role.description}</p>}
      {!role.isOwner && role.permissions.length === 0 && (
        <p className="rounded-md bg-warning-soft px-3 py-2 text-meta text-warning">
          No permissions yet. People with only this role can sign in but see nothing.
        </p>
      )}
      <div className="mt-auto flex flex-wrap gap-2 pt-1">
        <Button size="sm" variant="secondary" icon={editable ? Pencil : KeyRound} onClick={onEdit}>
          {editable ? 'Edit' : 'View permissions'}
        </Button>
        {deletable && (
          <Button size="sm" variant="ghost" icon={Trash2} onClick={onDelete}>
            Delete
          </Button>
        )}
        {canDelete && !role.isTemplate && role.assignedUserCount > 0 && (
          <span className="self-center text-meta text-subtle">Remove it from everyone to delete it.</span>
        )}
      </div>
    </article>
  );
}

/**
 * Create or edit a role. Ticking an action also ticks View for the same area, and
 * unticking View clears the area, because the other actions are useless without it.
 * Permissions the signed-in user doesn't hold are disabled: the API refuses them
 * (PERMISSION_ESCALATION).
 */
function RoleEditor({ role, catalogue, onClose, onSaved }) {
  const { access, can } = useAuth();
  const isNew = role === 'new';
  const current = isNew ? null : role;
  const readOnly = Boolean(current?.isOwner) || (!isNew && !can(PERMISSIONS.ROLES_EDIT));
  const groups = useMemo(() => groupCatalogue(catalogue), [catalogue]);

  const [form, setForm] = useState({ name: '', description: '', permissions: [] });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  // Load the role into the form whenever another one is opened.
  const [loadedFor, setLoadedFor] = useState(null);
  if (role !== loadedFor) {
    setLoadedFor(role);
    setErrors({});
    setForm({
      name: current?.name ?? '',
      description: current?.description ?? '',
      permissions: current ? [...current.permissions] : [],
    });
  }

  const grantable = (key) => hasPermission(access, key);

  function toggle(permission) {
    setErrors((x) => ({ ...x, form: null }));
    setForm((f) => {
      const set = new Set(f.permissions);
      const view = `${permission.resource}:VIEW`;
      if (set.has(permission.key)) {
        set.delete(permission.key);
        if (permission.action === 'VIEW') {
          for (const key of [...set]) if (key.startsWith(`${permission.resource}:`)) set.delete(key);
        }
      } else {
        set.add(permission.key);
        if (permission.action !== 'VIEW' && catalogue.some((p) => p.key === view) && grantable(view)) set.add(view);
      }
      return { ...f, permissions: [...set].sort() };
    });
  }

  async function submit(event) {
    event.preventDefault();
    if (!form.name.trim()) {
      setErrors({ name: 'Required.' });
      return;
    }
    setSaving(true);
    try {
      const description = form.description.trim() || null;
      let result;
      if (isNew) {
        result = await rolesService.create({ name: form.name.trim(), description, permissions: form.permissions });
      } else {
        const patch = { description, permissions: form.permissions };
        if (!current.isTemplate && form.name.trim() !== current.name) patch.name = form.name.trim();
        result = await rolesService.update(current.id, patch);
      }
      onSaved(result, isNew);
    } catch (error) {
      setErrors({ ...fieldErrors(error), form: errorMessage(error) });
    } finally {
      setSaving(false);
    }
  }

  const title = isNew ? 'New role' : readOnly ? current?.name : `Edit ${current?.name ?? 'role'}`;

  return (
    <Dialog
      open={Boolean(role)}
      onClose={() => !saving && onClose()}
      size="lg"
      title={title}
      description={
        current?.isOwner
          ? 'The Owner role holds every permission, including ones added later. It cannot be changed.'
          : 'Staff holding this role can do everything ticked below.'
      }
      footer={
        readOnly ? (
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="role-editor" loading={saving}>
              {isNew ? 'Create role' : 'Save changes'}
            </Button>
          </>
        )
      }
    >
      <form id="role-editor" onSubmit={submit} noValidate className="flex flex-col gap-4 pb-2">
        {errors.form && (
          <p role="alert" className="rounded-md border border-danger/40 bg-danger-soft px-3 py-2.5 text-body text-fg">
            {errors.form}
          </p>
        )}
        {!readOnly && (
          <>
            <TextField
              label="Name"
              value={form.name}
              maxLength={100}
              disabled={Boolean(current?.isTemplate)}
              hint={current?.isTemplate ? 'Template roles keep their name.' : undefined}
              onChange={(e) => {
                setForm((f) => ({ ...f, name: e.target.value }));
                setErrors((x) => ({ ...x, name: null }));
              }}
              error={errors.name}
              data-autofocus
            />
            <TextArea
              label="Description (optional)"
              value={form.description}
              maxLength={500}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              error={errors.description}
            />
          </>
        )}

        <fieldset className="flex flex-col gap-3" disabled={readOnly}>
          <legend className="mb-1 text-label font-medium text-fg">
            Permissions{' '}
            <span className="text-caption font-normal text-muted">
              ({current?.isOwner ? catalogue.length : form.permissions.length} of {catalogue.length})
            </span>
          </legend>
          {!readOnly && !access?.isOwner && (
            <p className="text-caption text-muted">You can only grant permissions you hold yourself.</p>
          )}
          {groups.map((group) => (
            <div key={group.resource} className="rounded-md border border-border">
              <p className="border-b border-border bg-surface-2 px-3 py-2 text-body font-medium text-fg">{group.label}</p>
              <ul className="divide-y divide-border">
                {group.permissions.map((permission) => {
                  const checked = current?.isOwner || form.permissions.includes(permission.key);
                  const locked = readOnly || (!checked && !grantable(permission.key));
                  return (
                    <li key={permission.key}>
                      <label
                        className={cn(
                          'flex min-h-11 items-start gap-3 px-3 py-2.5',
                          locked ? 'cursor-default' : 'cursor-pointer hover:bg-surface-2',
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={locked}
                          onChange={() => toggle(permission)}
                          className="mt-0.5 size-4 shrink-0 accent-fg disabled:opacity-55"
                        />
                        <span className="min-w-0">
                          <span className={cn('block text-caption font-medium', locked && !checked ? 'text-subtle' : 'text-fg')}>
                            {humanize(permission.action)}
                          </span>
                          <span className="block text-meta text-muted">{permission.description}</span>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </fieldset>
      </form>
    </Dialog>
  );
}
