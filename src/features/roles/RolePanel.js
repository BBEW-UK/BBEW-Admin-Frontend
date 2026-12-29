'use client';

import { Check, ChevronRight, Pencil, Trash2, Users } from 'lucide-react';
import { Fragment, useMemo, useState } from 'react';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { TextArea, TextField } from '@/components/ui/Field';
import { Skeleton } from '@/components/ui/States';
import { errorMessage, fieldErrors } from '@/lib/api/errors';
import { useAuth } from '@/lib/auth/AuthProvider';
import { PERMISSIONS, hasPermission, isOwnerOnly } from '@/lib/auth/permissions';
import { cn } from '@/lib/cn';
import { formatInteger, humanize } from '@/lib/format';
import { rolesService } from '@/lib/services/administration';

/** Names and row order (the sidebar's) of the permission resources; new ones go last, humanized. */
const RESOURCE_LABELS = {
  customers: 'Customer accounts',
  trade_applications: 'Trade applications',
  pricing: 'Pricing',
  pricing_costs: 'Cost prices & margins',
  promotions: 'Promotions & coupons',
  orders: 'Orders',
  orders_settings: 'Delivery charge',
  order_alerts: 'New order emails',
  quotes: 'Quotes',
  quote_alerts: 'Quote emails',
  carts: 'Abandoned baskets',
  payments: 'Payments',
  payment_alerts: 'Payment alerts',
  refunds: 'Refunds',
  invoices: 'Invoices & credit notes',
  catalogue: 'Catalogue',
  catalogue_imports: 'Catalogue CSV imports',
  inventory: 'Inventory',
  inventory_settings: 'Warehouses & thresholds',
  inventory_alerts: 'Low-stock emails',
  staff: 'Staff',
  roles: 'Roles & permissions',
  approvals: 'Approval queue',
};
const RESOURCE_ORDER = Object.keys(RESOURCE_LABELS);

/** Column order for actions (the backend's PermissionAction order). */
const ACTION_ORDER = ['VIEW', 'CREATE', 'EDIT', 'SUBMIT', 'APPROVE', 'PUBLISH', 'ARCHIVE', 'DELETE', 'EXPORT'];

/** Position in a list, with anything it does not know after the rest. */
const position = (list, value) => (list.includes(value) ? list.indexOf(value) : list.length);

/** The permission catalogue as a grid: one row per resource, one column per action in use. */
function toGrid(catalogue) {
  const rows = new Map();
  for (const permission of catalogue) {
    if (!rows.has(permission.resource)) rows.set(permission.resource, {});
    rows.get(permission.resource)[permission.action] = permission;
  }
  return {
    actions: [...new Set(catalogue.map((p) => p.action))].sort((a, b) => position(ACTION_ORDER, a) - position(ACTION_ORDER, b)),
    rows: [...rows.entries()]
      .map(([resource, byAction]) => ({ resource, label: RESOURCE_LABELS[resource] ?? humanize(resource), byAction }))
      .sort((a, b) => position(RESOURCE_ORDER, a.resource) - position(RESOURCE_ORDER, b.resource)),
  };
}

/** The editable part of a role (none: a new one). */
export const toForm = (role) => ({
  name: role?.name ?? '',
  description: role?.description ?? '',
  permissions: [...(role?.permissions ?? [])].sort(),
});

export const sameForm = (a, b) => a.name === b.name && a.description === b.description && a.permissions.join() === b.permissions.join();

export const peopleText = (n) => `${formatInteger(n)} ${n === 1 ? 'person' : 'people'}`;

/**
 * One role: its details and the permission table, edited in place. The parent holds the
 * unsaved `form`, so looking at another role does not lose it. Mount it with a key per role.
 *
 * @param {{ role: any | null, form: ReturnType<typeof toForm>, dirty: boolean, catalogue?: any[],
 *   onChange: (update: (form: any) => any) => void, onCancel: () => void,
 *   onSaved: (role: any, isNew: boolean) => void, onDelete: () => void }} props  role: null creates one.
 */
export function RolePanel({ role, form, dirty, catalogue: everything, onChange, onCancel, onSaved, onDelete }) {
  const { access, can } = useAuth();
  const isNew = !role;
  // A sub-admin who manages roles never sees the permissions only the main admin sets.
  const mainAdmin = !access || access.isOwner;
  const catalogue = useMemo(() => (mainAdmin ? everything : everything?.filter((p) => !isOwnerOnly(p.key))), [everything, mainAdmin]);
  const readOnly = Boolean(role?.isOwner) || (!isNew && !can(PERMISSIONS.ROLES_EDIT));
  const deletable = Boolean(role) && can(PERMISSIONS.ROLES_DELETE) && !role.isTemplate;
  const [editingDetails, setEditingDetails] = useState(false);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const showFields = !readOnly && (isNew || editingDetails);

  const grantable = (key) => hasPermission(access, key);

  /**
   * Ticking an action also ticks View for the same resource, and unticking View clears the
   * resource, because the other actions are useless without it.
   */
  function toggle(permission) {
    setErrors((x) => ({ ...x, form: null }));
    onChange((f) => {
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
    const name = form.name.trim();
    if (!name) {
      setEditingDetails(true);
      setErrors({ name: 'Required.' });
      return;
    }
    setSaving(true);
    try {
      const body = { description: form.description.trim() || null, permissions: form.permissions };
      if (isNew || (!role.isTemplate && name !== role.name)) body.name = name;
      const saved = isNew ? await rolesService.create(body) : await rolesService.update(role.id, body);
      setErrors({});
      setEditingDetails(false);
      onSaved(saved, isNew);
    } catch (error) {
      const fields = fieldErrors(error);
      if (fields.name || fields.description) setEditingDetails(true);
      setErrors({ ...fields, form: errorMessage(error) });
    } finally {
      setSaving(false);
    }
  }

  function cancel() {
    setErrors({});
    setEditingDetails(false);
    onCancel();
  }

  const total = catalogue?.length;
  const held = role?.isOwner ? total : form.permissions.filter((key) => mainAdmin || !isOwnerOnly(key)).length;

  return (
    <form onSubmit={submit} noValidate aria-label={role?.name ?? 'New role'} className="min-w-0 rounded-lg border border-border bg-surface shadow-card">
      <header className="flex flex-col gap-3 p-4 sm:p-5">
        <div>
          <div className="flex items-start justify-between gap-3">
            <h2 className="min-w-0 text-section break-words text-fg">{role?.name ?? 'New role'}</h2>
            {role && <RoleBadge role={role} />}
          </div>
          <p className="mt-1 text-body text-muted">
            {isNew ? 'Name the role, then tick what its holders may do.' : role.isOwner ? 'Holds every permission, including ones added later. It cannot be changed.' : role.description || 'No description yet.'}
          </p>
        </div>

        {role && !readOnly && (!showFields || deletable) && (
          <div className="flex flex-wrap items-center gap-2">
            {!showFields && (
              <Button size="sm" variant="secondary" icon={Pencil} onClick={() => setEditingDetails(true)}>
                {role.isTemplate ? 'Edit description' : 'Edit name and description'}
              </Button>
            )}
            {deletable && role.assignedUserCount === 0 && (
              <Button size="sm" variant="ghost" icon={Trash2} onClick={onDelete} disabled={saving}>
                Delete role
              </Button>
            )}
            {deletable && role.assignedUserCount > 0 && <p className="text-meta text-muted">To delete this role, first remove it from everyone.</p>}
          </div>
        )}

        {showFields && (
          <div className="flex flex-col gap-4">
            <TextField
              label="Name"
              value={form.name}
              maxLength={100}
              disabled={Boolean(role?.isTemplate)}
              hint={role?.isTemplate ? 'Template roles keep their name.' : undefined}
              onChange={(e) => {
                const { value } = e.target;
                onChange((f) => ({ ...f, name: value }));
                setErrors((x) => ({ ...x, name: null }));
              }}
              error={errors.name}
            />
            <TextArea
              label="Description (optional)"
              value={form.description}
              maxLength={500}
              onChange={(e) => {
                const { value } = e.target;
                onChange((f) => ({ ...f, description: value }));
              }}
              error={errors.description}
            />
          </div>
        )}

        {role && !role.isOwner && form.permissions.length === 0 && (
          <p className="rounded-md bg-warning-soft px-3 py-2 text-meta text-warning">No permissions yet. People with only this role can sign in but see nothing.</p>
        )}
        {!readOnly && access && !access.isOwner && <p className="text-meta text-muted">You can only grant permissions you hold yourself. The main admin sets permissions for staff, roles and the approval queue.</p>}
      </header>

      {catalogue ? (
        <PermissionTable
          catalogue={catalogue}
          roleName={role?.name ?? 'the new role'}
          isChecked={(key) => Boolean(role?.isOwner) || form.permissions.includes(key)}
          isLocked={(key) => readOnly || saving || (!form.permissions.includes(key) && !grantable(key))}
          onToggle={toggle}
        />
      ) : (
        <div className="border-t border-border p-4">
          <Skeleton className="h-96" />
        </div>
      )}

      <footer className="flex flex-col gap-3 border-t border-border p-4 sm:px-5">
        {errors.form && (
          <p role="alert" className="rounded-md border border-danger/40 bg-danger-soft px-3 py-2.5 text-body text-fg">
            {errors.form}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-body text-fg">
            <Users aria-hidden className="size-[18px] shrink-0 text-muted" />
            <span>
              {role && <span className="font-semibold">{peopleText(role.assignedUserCount)}</span>}
              {total !== undefined && (
                <span className="text-muted">
                  {role && ' · '}
                  {formatInteger(held)} of {formatInteger(total)} permissions
                </span>
              )}
            </span>
          </p>
          {!readOnly && (
            <div className="grid w-full grid-cols-[auto_minmax(0,1fr)] gap-2 sm:flex sm:w-auto">
              <Button variant="secondary" onClick={cancel} disabled={saving || (!isNew && !dirty && !editingDetails)}>
                Cancel
              </Button>
              <Button type="submit" icon={Check} loading={saving} disabled={!catalogue || (!isNew && !dirty)}>
                {isNew ? 'Create role' : 'Save changes'}
              </Button>
            </div>
          )}
        </div>
      </footer>
    </form>
  );
}

function RoleBadge({ role }) {
  if (role.isOwner) return <Badge tone="primary">Owner</Badge>;
  return role.isTemplate ? <Badge tone="info">Template</Badge> : <Badge>Custom</Badge>;
}

/**
 * Permissions by resource (rows) and action (columns). It scrolls inside its own box: the
 * name column stays put when the ticks scroll sideways, and the action names stay on top.
 * A name opens the descriptions of its permissions. Borders are on the cells, because
 * sticky cells lose collapsed ones.
 */
function PermissionTable({ catalogue, roleName, isChecked, isLocked, onToggle }) {
  const { actions, rows } = useMemo(() => toGrid(catalogue), [catalogue]);
  const [opened, setOpened] = useState(null);

  return (
    <div
      role="region"
      aria-label={`Permissions of ${roleName}`}
      tabIndex={0}
      className="@container relative max-h-[min(70dvh,46rem)] overflow-auto border-t border-border -outline-offset-2"
    >
      <table className="w-full min-w-max border-separate border-spacing-0 text-body">
        <thead>
          <tr className="text-meta text-muted">
            <th scope="col" className={cn(NAME_CELL, 'top-0 z-20 bg-surface-2 px-3 py-3 text-left font-semibold sm:pl-5')}>
              Permission
            </th>
            {actions.map((action) => (
              <th key={action} scope="col" className="sticky top-0 z-10 min-w-18 border-b border-border bg-surface-2 px-1.5 py-3 text-center font-semibold">
                {humanize(action)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const open = opened === row.resource;
            const detailsId = `permission-${row.resource}`;
            return (
              <Fragment key={row.resource}>
                <tr className="group">
                  <th scope="row" className={cn(NAME_CELL, 'z-10 bg-surface p-0 text-left group-hover:bg-surface-2')}>
                    <button
                      type="button"
                      aria-expanded={open}
                      aria-controls={open ? detailsId : undefined}
                      onClick={() => setOpened(open ? null : row.resource)}
                      className="flex min-h-13 w-full items-center gap-1.5 px-3 py-2 text-left font-semibold text-fg -outline-offset-2 sm:pl-5"
                    >
                      <span className="min-w-0 flex-1">{row.label}</span>
                      <ChevronRight aria-hidden className={cn('size-4 shrink-0 text-subtle transition-transform motion-reduce:transition-none', open && 'rotate-90')} />
                    </button>
                  </th>
                  {actions.map((action) => {
                    const permission = row.byAction[action];
                    if (!permission) {
                      return (
                        <td key={action} className="border-b border-border text-center text-subtle group-hover:bg-surface-2">
                          <span aria-hidden>–</span>
                          <span className="sr-only">Not applicable</span>
                        </td>
                      );
                    }
                    const locked = isLocked(permission.key);
                    return (
                      <td key={action} className="border-b border-border p-0 group-hover:bg-surface-2">
                        <label title={permission.description} className={cn('grid min-h-13 place-items-center', locked ? 'cursor-not-allowed' : 'cursor-pointer')}>
                          <input
                            type="checkbox"
                            aria-label={`${row.label}: ${humanize(action)}`}
                            checked={isChecked(permission.key)}
                            disabled={locked}
                            onChange={() => onToggle(permission)}
                            className="checkbox"
                          />
                        </label>
                      </td>
                    );
                  })}
                </tr>
                {open && (
                  <tr id={detailsId}>
                    <td colSpan={actions.length + 1} className="border-b border-border bg-surface-2 p-0">
                      {/* As wide as the box, not the table, so the text never scrolls away. */}
                      <dl className="sticky left-0 flex w-[100cqw] flex-col gap-2 px-3 py-3 text-meta sm:px-5">
                        {actions
                          .filter((action) => row.byAction[action])
                          .map((action) => (
                            <div key={action} className="flex flex-col gap-x-3 sm:flex-row">
                              <dt className="shrink-0 font-semibold text-fg sm:w-20">{humanize(action)}</dt>
                              <dd className="min-w-0 text-muted">{row.byAction[action].description}</dd>
                            </div>
                          ))}
                      </dl>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** The pinned first column. */
const NAME_CELL = 'sticky left-0 w-38 min-w-38 max-w-38 border-r border-b border-border sm:w-47 sm:min-w-47 sm:max-w-none';

