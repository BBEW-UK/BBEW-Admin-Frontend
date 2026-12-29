'use client';

import { ChevronRight, KeyRound, Lock, Plus, Users } from 'lucide-react';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'motion/react';
import { useMemo, useRef, useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { KpiGrid } from '@/components/ui/KpiCards';
import { Panel } from '@/components/ui/Panel';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/States';
import { useAuth } from '@/lib/auth/AuthProvider';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { cn } from '@/lib/cn';
import { formatInteger } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { spring } from '@/lib/motion';
import { rolesService, staffService } from '@/lib/services/administration';

import { peopleText, RolePanel, sameForm, toForm } from './RolePanel';

/** Key of the role being created, in the selection and the drafts. */
const NEW = 'new';

/**
 * Roles and what each one may do (GET /admin/roles, GET /admin/permissions).
 * Owner holds every permission and cannot be changed. Template roles (Supervisor,
 * Sales / Account, Product / Content) keep their names and can't be deleted, but their
 * permissions can be set. Custom roles can be deleted once nobody holds them.
 *
 * The client review's layout (ADR 0016): the roles, and beside them the chosen role's
 * permission table. Unsaved changes are kept per role while others are looked at.
 */
export function RolesView() {
  const { can, refreshAccess } = useAuth();
  const { toast, undoable } = useToast();
  const roles = useResource(() => rolesService.list(), []);
  const catalogue = useResource(() => rolesService.permissions(), []);
  const [chosen, setChosen] = useState(null); // role id | NEW
  const [drafts, setDrafts] = useState({}); // unsaved forms by role id (or NEW)
  const panelRef = useRef(null);
  const reduceMotion = useReducedMotion();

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
      caption: () => 'Can sign in',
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

  // Opens on the first role that can be changed; also after the shown one is deleted.
  const selectedId = chosen === NEW || sorted.some((r) => r.id === chosen) ? chosen : (sorted.find((r) => !r.isOwner) ?? sorted[0])?.id;
  const selected = selectedId === NEW ? null : sorted.find((r) => r.id === selectedId);
  const isDirty = (role) => Boolean(drafts[role.id]) && !sameForm(drafts[role.id], toForm(role));

  const setDraft = (id, form) =>
    setDrafts((all) => {
      const next = { ...all };
      if (form) next[id] = form;
      else delete next[id];
      return next;
    });

  function select(id) {
    setChosen(id);
    // Stacked layout: bring the table into view.
    if (!window.matchMedia('(min-width: 80rem)').matches) {
      requestAnimationFrame(() => panelRef.current?.scrollIntoView({ block: 'start', behavior: reduceMotion ? 'auto' : 'smooth' }));
    }
  }

  function create() {
    if (!drafts[NEW]) setDraft(NEW, toForm(null));
    select(NEW);
  }

  function saved(role, isNew) {
    roles.setData((list) => (isNew ? [...list, role] : list.map((r) => (r.id === role.id ? role : r))));
    setDraft(isNew ? NEW : role.id, null);
    // Someone may have moved to another role while this one was being saved.
    if (isNew) setChosen((current) => (current === NEW ? role.id : current));
    toast({ title: isNew ? `Created ${role.name}` : `Saved ${role.name}`, tone: 'success' });
    // The signed-in user may hold this role: re-read what they can do.
    refreshAccess();
  }

  function remove(role) {
    const index = roles.data.findIndex((r) => r.id === role.id);
    roles.setData((list) => list.filter((r) => r.id !== role.id));
    setDraft(role.id, null);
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
          <div className="flex w-full flex-wrap gap-2 *:flex-1 sm:w-auto sm:*:flex-none">
            {canViewStaff && (
              <Button variant="secondary" icon={Users} href="/staff">
                Manage staff
              </Button>
            )}
            {can(PERMISSIONS.ROLES_CREATE) && (
              <Button icon={Plus} onClick={create} disabled={!catalogue.data}>
                New role
              </Button>
            )}
          </div>
        }
      />

      {!error && <KpiGrid label="Roles summary" columns={6} cards={kpiCards} data={kpiData} />}

      {error ? (
        <ErrorState error={error} onRetry={() => (roles.error ? roles.reload() : catalogue.reload())} />
      ) : !roles.data ? (
        <div role="status" aria-label="Loading" className={LAYOUT}>
          <Skeleton className="h-96" />
          <Skeleton className="h-96" />
        </div>
      ) : sorted.length === 0 ? (
        <EmptyState icon={KeyRound} title="No roles" />
      ) : (
        <div className={LAYOUT}>
          <div className="flex min-w-0 flex-col gap-4">
            <Panel title="Roles" flush>
              <LayoutGroup>
                <ul className="grid grid-cols-1 gap-1 p-2 sm:grid-cols-2 xl:grid-cols-1">
                  <AnimatePresence initial={false}>
                    {sorted.map((role) => (
                      <motion.li key={role.id} layout transition={spring.layout} exit={{ opacity: 0, scale: 0.96 }} className="min-w-0">
                        <RoleButton
                          name={role.name}
                          detail={peopleText(role.assignedUserCount)}
                          locked={role.isOwner}
                          unsaved={isDirty(role)}
                          selected={role.id === selectedId}
                          onClick={() => select(role.id)}
                        />
                      </motion.li>
                    ))}
                    {drafts[NEW] && (
                      <motion.li key={NEW} layout transition={spring.layout} exit={{ opacity: 0, scale: 0.96 }} className="min-w-0">
                        <RoleButton name={drafts[NEW].name.trim() || 'New role'} unsaved selected={selectedId === NEW} onClick={() => select(NEW)} />
                      </motion.li>
                    )}
                  </AnimatePresence>
                </ul>
              </LayoutGroup>
            </Panel>
            <section aria-labelledby="system-roles" className="rounded-lg bg-info-soft p-4 max-xl:hidden">
              <h2 id="system-roles" className="flex items-center gap-2 font-sans text-body font-semibold text-info">
                <Lock aria-hidden className="size-[18px]" />
                Built-in roles
              </h2>
              <p className="mt-1 text-meta text-info">Owner always holds every permission. Template roles keep their names and can&apos;t be deleted.</p>
            </section>
          </div>

          <div ref={panelRef} className="min-w-0 scroll-mt-32">
            <RolePanel
              key={selectedId}
              role={selected}
              form={drafts[selectedId] ?? toForm(selected)}
              dirty={Boolean(selected) && isDirty(selected)}
              catalogue={catalogue.data}
              onChange={(update) => setDrafts((all) => ({ ...all, [selectedId]: update(all[selectedId] ?? toForm(selected)) }))}
              onCancel={() => {
                setDraft(selectedId, null);
                if (!selected) setChosen(null);
              }}
              onSaved={saved}
              onDelete={() => remove(selected)}
            />
          </div>
        </div>
      )}
    </>
  );
}

const LAYOUT = 'grid grid-cols-1 items-start gap-4 xl:grid-cols-[16rem_minmax(0,1fr)]';

function RoleButton({ name, detail, locked = false, unsaved, selected, onClick }) {
  const Icon = locked ? Lock : KeyRound;
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        'flex min-h-14 w-full items-center gap-3 rounded-md border px-2.5 py-2 text-left transition-colors',
        selected ? 'border-primary bg-primary-soft' : 'border-transparent hover:bg-surface-2',
      )}
    >
      <span className={cn('grid size-10 shrink-0 place-items-center rounded-md', selected ? 'bg-primary text-primary-fg' : 'bg-surface-2 text-fg')}>
        <Icon aria-hidden className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-body font-semibold text-fg">{name}</span>
        <span className="block truncate text-meta text-muted">
          {detail}
          {unsaved && <span className="text-warning">{detail && ' · '}Unsaved</span>}
        </span>
      </span>
      <ChevronRight aria-hidden className="size-4 shrink-0 text-subtle" />
    </button>
  );
}
