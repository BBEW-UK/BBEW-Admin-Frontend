'use client';

import { Ban, Check, LogOut, Plus, RefreshCcw, ShieldAlert, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useLayoutEffect, useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import { ActionDialog } from '@/components/screens/ActionDialog';
import { ExportButton } from '@/components/screens/ExportDialog';
import { ListScreen } from '@/components/screens/ListScreen';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { DataTable, Stacked } from '@/components/ui/DataTable';
import { Dialog } from '@/components/ui/Dialog';
import { SelectField, TextArea, TextField } from '@/components/ui/Field';
import { KpiGrid } from '@/components/ui/KpiCards';
import { DefinitionList, Panel, Timeline } from '@/components/ui/Panel';
import { EmptyState, ListSkeleton } from '@/components/ui/States';
import { Tabs } from '@/components/ui/Tabs';
import { errorMessage } from '@/lib/api/errors';
import { formatDateTime, formatMoney } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { AUDIT_MODULES, DURATIONS, governanceService, REQUEST_CATEGORIES, REQUEST_STATUSES, RULE_MODULES } from '@/lib/services/governance';

const REQUEST_LABELS = { PENDING: 'Pending', UNDER_REVIEW: 'Under review', CHANGES_REQUESTED: 'Changes requested', APPROVED: 'Approved', REJECTED: 'Rejected', EXPIRED: 'Expired', WITHDRAWN: 'Withdrawn' };
const CATEGORY_LABELS = { TEMPORARY_ACCESS: 'Temporary access', ROLE_CHANGE: 'Role change', APPROVAL_RULE_CHANGE: 'Approval rule change', BULK_CATALOGUE_OPERATION: 'Bulk catalogue operation' };
const durationLabel = (h) => (h == null ? 'Permanent' : DURATIONS.find((d) => d.value === h)?.label ?? `${h} hours`);
const left = (h) => (h == null ? '—' : h < 48 ? `${h}h left` : `${Math.round(h / 24)} days left`);

const LINKS = [
  { href: '/access-requests', label: 'Access requests' },
  { href: '/my-requests', label: 'My requests' },
  { href: '/access-extensions', label: 'Temporary access' },
  { href: '/approval-rules', label: 'Approval rules' },
  { href: '/audit-logs', label: 'Audit log' },
  { href: '/security-sessions', label: 'Security and sessions' },
  { href: '/admin-profile', label: 'Admin profile' },
];

function GovernanceNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Access governance" className="mb-5 flex gap-1 overflow-x-auto">
      {LINKS.map((l) => (
        <Button key={l.href} href={l.href} size="sm" variant={pathname === l.href ? 'primary' : 'ghost'} aria-current={pathname === l.href ? 'page' : undefined}>
          {l.label}
        </Button>
      ))}
    </nav>
  );
}

function RequestStatus({ status }) {
  return <StatusBadge status={status} label={REQUEST_LABELS[status]} />;
}

// --------------------------------------------------------------------------- access requests (86)

const REQUEST_CARDS = [
  { id: 'total', label: 'All requests', value: (d) => d.total },
  { id: 'pending', label: 'Pending', tone: 'accent', value: (d) => d.PENDING, href: '/access-requests?tab=PENDING' },
  { id: 'review', label: 'Under review', value: (d) => d.UNDER_REVIEW, href: '/access-requests?tab=UNDER_REVIEW' },
  { id: 'approved', label: 'Approved', value: (d) => d.APPROVED, href: '/access-requests?tab=APPROVED' },
  { id: 'rejected', label: 'Rejected', value: (d) => d.REJECTED, href: '/access-requests?tab=REJECTED' },
  { id: 'expired', label: 'Expired', tone: 'signature', value: (d) => d.EXPIRED, href: '/access-requests?tab=EXPIRED' },
];

/** Access requests, design 86. Nobody can approve their own request. */
export function AccessRequestsView() {
  const [open, setOpen] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  useLayoutEffect(() => () => setOpen(null), []);
  return (
    <>
      <GovernanceNav />
      <ListScreen
        id="access-requests"
        eyebrow="Roles and access"
        title="Access requests"
        description="Staff requests for extra roles or temporary access. Approving temporary access grants the role until a fixed time."
        actions={
          <Button variant="secondary" href="/access-extensions">
            Temporary access
          </Button>
        }
        kpis={{ label: 'Request summary', cards: REQUEST_CARDS, load: governanceService.requestSummary, columns: 6 }}
        tabs={REQUEST_STATUSES.map((s) => ({ value: s, label: REQUEST_LABELS[s] }))}
        tabLabel="Request status"
        load={governanceService.listRequests}
        counts={governanceService.requestCounts}
        searchPlaceholder="Search request, staff member or role…"
        columns={[
          { key: 'number', header: 'Request', primary: true, cell: (r) => <Stacked main={r.number} detail={CATEGORY_LABELS[r.category]} /> },
          { key: 'requester', header: 'Requested by', mobile: 'subtitle', cell: (r) => r.requester.name },
          { key: 'role', header: 'Access', cell: (r) => r.role?.name ?? '—' },
          { key: 'duration', header: 'Duration', cell: (r) => durationLabel(r.durationHours) },
          { key: 'submitted', header: 'Submitted', cell: (r) => formatDateTime(r.submittedAt) },
          { key: 'status', header: 'Status', mobile: 'end', cell: (r) => <RequestStatus status={r.status} /> },
        ]}
        onRowOpen={setOpen}
        caption="Access requests"
        reloadKey={reloadKey}
      />
      {open && <ReviewDialog key={open.id} request={open} onClose={() => setOpen(null)} onDone={() => setReloadKey((k) => k + 1)} />}
    </>
  );
}

function ReviewDialog({ request: r, onClose, onDone }) {
  const { toast } = useToast();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const open = ['PENDING', 'UNDER_REVIEW'].includes(r.status);
  const decide = async (decision, message) => {
    setBusy(decision);
    setError(null);
    try {
      await governanceService.decideRequest(r.id, { decision, note });
      toast({ title: message, tone: 'success' });
      onDone();
      onClose();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(null);
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      size="drawer"
      title={`${r.number} · ${CATEGORY_LABELS[r.category]}`}
      footer={
        open && (
          <>
            <Button variant="ghost" loading={busy === 'REJECTED'} onClick={() => decide('REJECTED', 'Request rejected')}>
              Reject
            </Button>
            <Button variant="secondary" loading={busy === 'CHANGES_REQUESTED'} onClick={() => decide('CHANGES_REQUESTED', 'Changes requested')}>
              Request changes
            </Button>
            <Button icon={Check} loading={busy === 'APPROVED'} onClick={() => decide('APPROVED', r.category === 'TEMPORARY_ACCESS' ? 'Approved; temporary access granted' : 'Request approved')}>
              Approve
            </Button>
          </>
        )
      }
    >
      <div className="flex flex-col gap-4">
        <RequestStatus status={r.status} />
        <DefinitionList
          columns={1}
          items={[
            { label: 'Requested by', value: r.requester.name },
            { label: 'Access', value: r.role?.name ?? '—' },
            { label: 'Duration', value: durationLabel(r.durationHours) },
            { label: 'Submitted', value: `${formatDateTime(r.submittedAt)} · version ${r.version}` },
            { label: 'Justification', value: r.justification },
            ...(r.reviewer ? [{ label: 'Reviewer', value: `${r.reviewer}${r.decidedAt ? ` · ${formatDateTime(r.decidedAt)}` : ''}` }] : []),
            ...(r.reviewNote ? [{ label: 'Reviewer note', value: r.reviewNote }] : []),
          ]}
        />
        {open && <TextArea label="Note to the requester" rows={3} value={note} onChange={(e) => setNote(e.target.value)} hint="Required when rejecting or asking for changes" />}
        {error && (
          <p role="alert" className="rounded-md border border-danger/40 bg-danger-soft p-3 text-body text-fg">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}

// --------------------------------------------------------------------------- my requests (89)

/** My requests, design 89: submit, revise and withdraw your own requests. */
export function MyRequestsView() {
  const { toast } = useToast();
  const [reloadKey, setReloadKey] = useState(0);
  const [creating, setCreating] = useState(false);
  const [revising, setRevising] = useState(null);
  useLayoutEffect(
    () => () => {
      setCreating(false);
      setRevising(null);
    },
    [],
  );
  const list = useResource(() => governanceService.myRequests(), [reloadKey]);
  const reload = () => setReloadKey((k) => k + 1);
  return (
    <>
      <GovernanceNav />
      <PageHeader
        eyebrow="Roles and access"
        title="My requests"
        description="Requests you have submitted. Another administrator reviews each one."
        actions={
          <Button icon={Plus} onClick={() => setCreating(true)}>
            New request
          </Button>
        }
      />
      <DataTable
        caption="My requests"
        rows={list.data}
        error={list.error}
        onRetry={list.reload}
        empty={{ title: 'No requests yet', description: 'Ask for temporary access, a role change or an approval rule change.' }}
        columns={[
          { key: 'number', header: 'Request', primary: true, cell: (r) => <Stacked main={r.number} detail={`${CATEGORY_LABELS[r.category]}${r.role ? ` · ${r.role.name}` : ''}`} /> },
          { key: 'version', header: 'Version', cell: (r) => `v${r.version}` },
          { key: 'submitted', header: 'Submitted', mobile: 'subtitle', cell: (r) => formatDateTime(r.submittedAt) },
          { key: 'status', header: 'Status', mobile: 'end', cell: (r) => <RequestStatus status={r.status} /> },
          {
            key: 'actions',
            header: 'Actions',
            cell: (r) => (
              <span className="flex flex-wrap gap-1">
                {r.status === 'CHANGES_REQUESTED' && (
                  <Button size="sm" variant="secondary" onClick={() => setRevising(r)}>
                    Revise and resubmit
                  </Button>
                )}
                {['PENDING', 'CHANGES_REQUESTED'].includes(r.status) && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await governanceService.withdrawRequest(r.id);
                      toast({ title: `${r.number} withdrawn`, tone: 'success' });
                      reload();
                    }}
                  >
                    Withdraw
                  </Button>
                )}
              </span>
            ),
          },
        ]}
      />
      <NewRequestDialog open={creating} onClose={() => setCreating(false)} onDone={reload} />
      {revising && <ReviseDialog key={revising.id} request={revising} onClose={() => setRevising(null)} onDone={reload} />}
    </>
  );
}

function NewRequestDialog({ open, onClose, onDone }) {
  const [form, setForm] = useState({ category: 'TEMPORARY_ACCESS', roleId: '', durationHours: 48, justification: '' });
  const roles = useResource(() => governanceService.roles(), []);
  const needsRole = ['TEMPORARY_ACCESS', 'ROLE_CHANGE'].includes(form.category);
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title="New request"
      confirmLabel="Submit request"
      successMessage="Request submitted for review"
      onConfirm={async () => {
        await governanceService.submitRequest(form);
        setForm((f) => ({ ...f, justification: '' }));
        onDone();
      }}
    >
      <SelectField label="Request type" value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} options={REQUEST_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABELS[c] }))} />
      {needsRole && <SelectField label="Role" value={form.roleId} onChange={(e) => setForm((f) => ({ ...f, roleId: e.target.value }))} options={[{ value: '', label: 'Choose a role' }, ...(roles.data ?? []).map((r) => ({ value: r.id, label: r.name }))]} />}
      {form.category === 'TEMPORARY_ACCESS' && <SelectField label="Duration" value={String(form.durationHours)} onChange={(e) => setForm((f) => ({ ...f, durationHours: Number(e.target.value) }))} options={DURATIONS.map((d) => ({ value: String(d.value), label: d.label }))} />}
      <TextArea label="Justification" rows={4} value={form.justification} onChange={(e) => setForm((f) => ({ ...f, justification: e.target.value }))} placeholder="Business reason and how long you need it" />
    </ActionDialog>
  );
}

function ReviseDialog({ request: r, onClose, onDone }) {
  const [justification, setJustification] = useState(r.justification);
  const [hours, setHours] = useState(String(r.durationHours ?? ''));
  return (
    <ActionDialog
      open
      onClose={onClose}
      title={`Revise ${r.number}`}
      description={r.reviewNote ? `Reviewer: ${r.reviewNote}` : undefined}
      confirmLabel="Resubmit"
      successMessage="Request resubmitted"
      onConfirm={async () => {
        await governanceService.resubmitRequest(r.id, { justification, durationHours: hours });
        onDone();
      }}
    >
      {r.durationHours != null && <SelectField label="Duration" value={hours} onChange={(e) => setHours(e.target.value)} options={DURATIONS.map((d) => ({ value: String(d.value), label: d.label }))} />}
      <TextArea label="Justification" rows={4} value={justification} onChange={(e) => setJustification(e.target.value)} />
    </ActionDialog>
  );
}

// --------------------------------------------------------------------------- temporary access (90)

/** Access extensions and temporary permissions, design 90. Grants never renew automatically. */
export function AccessExtensionsView() {
  const { toast } = useToast();
  const [reloadKey, setReloadKey] = useState(0);
  const [granting, setGranting] = useState(false);
  const [revoking, setRevoking] = useState(null);
  useLayoutEffect(
    () => () => {
      setGranting(false);
      setRevoking(null);
    },
    [],
  );
  const reload = () => setReloadKey((k) => k + 1);
  return (
    <>
      <GovernanceNav />
      <ListScreen
        id="grants"
        eyebrow="Roles and access"
        title="Temporary access"
        description="Roles granted until a fixed time (Europe/London). Nothing renews automatically; an extension needs a new decision."
        actions={
          <Button icon={Plus} onClick={() => setGranting(true)}>
            Grant temporary access
          </Button>
        }
        tabs={[
          { value: 'ACTIVE', label: 'Active' },
          { value: 'EXPIRING', label: 'Expiring within 48h' },
          { value: 'EXTENSION_REQUESTED', label: 'Extension requested' },
          { value: 'EXPIRED', label: 'Expired' },
          { value: 'REVOKED', label: 'Revoked' },
        ]}
        tabLabel="Grant state"
        load={governanceService.listGrants}
        counts={governanceService.grantCounts}
        searchPlaceholder="Search grant, staff member or role…"
        columns={[
          { key: 'number', header: 'Grant', primary: true, cell: (g) => <Stacked main={g.number} detail={g.reason} /> },
          { key: 'staff', header: 'Staff member', mobile: 'subtitle', cell: (g) => g.staff.name },
          { key: 'role', header: 'Role', cell: (g) => <Stacked main={g.role.name} detail={`${g.role.permissions.length} permissions`} /> },
          { key: 'expires', header: 'Expires', cell: (g) => formatDateTime(g.expiresAt) },
          { key: 'left', header: 'Remaining', cell: (g) => (g.hoursLeft == null ? '—' : <Badge tone={g.hoursLeft <= 48 ? 'warning' : 'neutral'}>{left(g.hoursLeft)}</Badge>) },
          { key: 'approver', header: 'Approved by', cell: (g) => g.approver },
          { key: 'status', header: 'Status', mobile: 'end', cell: (g) => <StatusBadge status={g.status} label={g.extensionRequested && g.status === 'ACTIVE' ? 'Extension requested' : undefined} /> },
          {
            key: 'actions',
            header: 'Actions',
            cell: (g) =>
              g.status === 'ACTIVE' && (
                <span className="flex flex-wrap gap-1">
                  {g.extensionRequested && (
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={RefreshCcw}
                      onClick={async () => {
                        await governanceService.extend(g.id, 48);
                        toast({ title: `${g.number} extended by 48 hours`, tone: 'success' });
                        reload();
                      }}
                    >
                      Extend 48h
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" icon={Ban} onClick={() => setRevoking(g)}>
                    Revoke
                  </Button>
                </span>
              ),
          },
        ]}
        caption="Temporary access grants"
        reloadKey={reloadKey}
      />
      <GrantDialog open={granting} onClose={() => setGranting(false)} onDone={reload} />
      <ActionDialog
        open={Boolean(revoking)}
        onClose={() => setRevoking(null)}
        title={`Revoke ${revoking?.number ?? ''}`}
        description={revoking ? `${revoking.staff.name} loses the ${revoking.role.name} role now.` : undefined}
        confirmLabel="Revoke now"
        tone="danger"
        successMessage="Access revoked"
        noteLabel="Reason"
        noteRequired
        onConfirm={async ({ note }) => {
          await governanceService.revoke(revoking.id, note);
          reload();
        }}
      />
    </>
  );
}

function GrantDialog({ open, onClose, onDone }) {
  const [form, setForm] = useState({ staffId: '', roleId: '', durationHours: 48, reason: '' });
  const people = useResource(() => governanceService.people(), []);
  const roles = useResource(() => governanceService.roles(), []);
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title="Grant temporary access"
      description="You cannot grant access to yourself."
      confirmLabel="Grant access"
      successMessage="Temporary access granted"
      onConfirm={async () => {
        await governanceService.grant(form);
        setForm({ staffId: '', roleId: '', durationHours: 48, reason: '' });
        onDone();
      }}
    >
      <SelectField label="Staff member" value={form.staffId} onChange={(e) => setForm((f) => ({ ...f, staffId: e.target.value }))} options={[{ value: '', label: 'Choose a staff member' }, ...(people.data ?? []).map((p) => ({ value: p.id, label: p.name }))]} />
      <SelectField label="Role" value={form.roleId} onChange={(e) => setForm((f) => ({ ...f, roleId: e.target.value }))} options={[{ value: '', label: 'Choose a role' }, ...(roles.data ?? []).map((r) => ({ value: r.id, label: `${r.name} (${r.permissions.length} permissions)` }))]} />
      <SelectField label="Duration (no auto-renewal)" value={String(form.durationHours)} onChange={(e) => setForm((f) => ({ ...f, durationHours: Number(e.target.value) }))} options={DURATIONS.map((d) => ({ value: String(d.value), label: d.label }))} />
      <TextField label="Reason" value={form.reason} onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))} />
    </ActionDialog>
  );
}

// --------------------------------------------------------------------------- approval rules (91)

const MODE_LABELS = { SINGLE: 'One reviewer', DUAL: 'Two reviewers' };
const KIND_LABELS = { ALWAYS: 'Every time', AMOUNT: 'Amount over (£ inc VAT)', PERCENT: 'Percentage over' };

/** Approval rules, design 91, with a simulator. */
export function ApprovalRulesView() {
  const [reloadKey, setReloadKey] = useState(0);
  const [editing, setEditing] = useState(null);
  const [simulating, setSimulating] = useState(false);
  useLayoutEffect(
    () => () => {
      setEditing(null);
      setSimulating(false);
    },
    [],
  );
  const list = useResource(() => governanceService.listRules(), [reloadKey]);
  return (
    <>
      <GovernanceNav />
      <PageHeader
        eyebrow="Roles and access"
        title="Approval rules"
        description="Which actions need approval, the threshold, how many reviewers and how long they have before it escalates. Every change is versioned."
        actions={
          <Button variant="secondary" onClick={() => setSimulating(true)}>
            Test a rule
          </Button>
        }
      />
      <DataTable
        caption="Approval rules"
        rows={list.data}
        error={list.error}
        onRetry={list.reload}
        onRowOpen={setEditing}
        columns={[
          { key: 'rule', header: 'Rule', primary: true, cell: (r) => <Stacked main={`${r.module}: ${r.action}`} detail={r.number} /> },
          { key: 'trigger', header: 'Applies when', mobile: 'subtitle', cell: (r) => (r.kind === 'AMOUNT' ? `Over ${formatMoney(r.threshold)}` : r.kind === 'PERCENT' ? `Over ${r.threshold}%` : 'Every time') },
          { key: 'mode', header: 'Reviewers', cell: (r) => MODE_LABELS[r.mode] },
          { key: 'sla', header: 'Review time', cell: (r) => <Stacked main={`${r.slaHours} hours`} detail={`Then ${r.escalateTo}`} /> },
          { key: 'version', header: 'Version', cell: (r) => `v${r.version}` },
          { key: 'state', header: 'State', mobile: 'end', cell: (r) => <StatusBadge status={r.state} /> },
        ]}
      />
      {editing && <RuleDialog key={editing.id} rule={editing} onClose={() => setEditing(null)} onDone={() => setReloadKey((k) => k + 1)} />}
      <SimulateDialog open={simulating} onClose={() => setSimulating(false)} />
    </>
  );
}

function RuleDialog({ rule, onClose, onDone }) {
  const [form, setForm] = useState(rule);
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  return (
    <ActionDialog
      open
      onClose={onClose}
      title={`${rule.number} · ${rule.module}: ${rule.action}`}
      description={`Saving makes version ${rule.version + 1}. Pending items keep the rule they were submitted under.`}
      confirmLabel="Save new version"
      successMessage="Rule saved"
      onConfirm={async () => {
        await governanceService.saveRule(form);
        onDone();
      }}
    >
      <SelectField label="Applies when" value={form.kind} onChange={(e) => set({ kind: e.target.value })} options={Object.entries(KIND_LABELS).map(([value, label]) => ({ value, label }))} />
      {form.kind !== 'ALWAYS' && <TextField label={form.kind === 'AMOUNT' ? 'Threshold (£ inc VAT)' : 'Threshold (%)'} inputMode="decimal" value={form.threshold ?? ''} onChange={(e) => set({ threshold: e.target.value })} />}
      <SelectField label="Reviewers" value={form.mode} onChange={(e) => set({ mode: e.target.value })} options={Object.entries(MODE_LABELS).map(([value, label]) => ({ value, label }))} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Review time (hours)" type="number" min={1} value={form.slaHours} onChange={(e) => set({ slaHours: e.target.value })} />
        <TextField label="Escalate to" value={form.escalateTo} onChange={(e) => set({ escalateTo: e.target.value })} />
      </div>
      <SelectField label="State" value={form.state} onChange={(e) => set({ state: e.target.value })} options={[{ value: 'ACTIVE', label: 'Active' }, { value: 'DRAFT', label: 'Draft (not applied)' }]} />
    </ActionDialog>
  );
}

function SimulateDialog({ open, onClose }) {
  const [module, setModule] = useState(RULE_MODULES[0]);
  const [value, setValue] = useState('');
  const result = useResource(() => (open ? governanceService.simulate({ module, value }) : Promise.resolve(null)), [open, module, value]);
  const r = result.data;
  return (
    <Dialog open={open} onClose={onClose} title="Test approval rules" description="See which active rules apply to an action.">
      <div className="flex flex-col gap-4">
        <SelectField label="Module" value={module} onChange={(e) => setModule(e.target.value)} options={RULE_MODULES.map((m) => ({ value: m, label: m }))} />
        <TextField label="Amount or percentage" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder="For example 650.00" />
        {r && (
          <div className="rounded-md border border-border bg-surface-2 p-3 text-body text-fg" aria-live="polite">
            {r.applied.length ? (
              <>
                <p className="font-medium">
                  Needs {r.reviewers === 2 ? 'two reviewers' : 'one reviewer'} within {r.slaHours} hours.
                </p>
                <ul className="mt-1 list-disc pl-5 text-muted">
                  {r.applied.map((x) => (
                    <li key={x.id}>
                      {x.number}: {x.action}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p>No active rule applies; the action goes ahead without approval.</p>
            )}
          </div>
        )}
      </div>
    </Dialog>
  );
}

// --------------------------------------------------------------------------- audit log (92)

const AUDIT_CARDS = [
  { id: 'today', label: 'Events today', value: (d) => d.today },
  { id: 'products', label: 'Product changes', value: (d) => d.products },
  { id: 'approvals', label: 'Approval decisions', value: (d) => d.approvals },
  { id: 'security', label: 'Security events', value: (d) => d.security },
  { id: 'failed', label: 'Failed actions', tone: 'signature', value: (d) => d.failed, href: '/audit-logs?tab=FAILED' },
];

const auditExport = [{ id: 'event', label: 'Events', required: true, columns: ['Time', 'Actor', 'Role', 'Module', 'Action', 'Entity', 'Outcome', 'Correlation ID'].map((k) => ({ label: k, value: (r) => r[k] })) }];

/** Global activity and audit log, design 92. Read-only and append-only. */
export function AuditLogsView() {
  const [open, setOpen] = useState(null);
  useLayoutEffect(() => () => setOpen(null), []);
  return (
    <>
      <GovernanceNav />
      <ListScreen
        id="audit"
        eyebrow="Roles and access"
        title="Audit log"
        description="Every administrative, approval, catalogue and security event, in Europe/London time. Entries cannot be edited or deleted."
        actions={<ExportButton noun="events" fileName="audit-log" load={governanceService.exportAudit} groups={auditExport} />}
        kpis={{ label: 'Audit summary', cards: AUDIT_CARDS, load: governanceService.auditSummary, columns: 6 }}
        tabs={[
          { value: 'SUCCESS', label: 'Succeeded' },
          { value: 'FAILED', label: 'Failed' },
        ]}
        tabLabel="Outcome"
        load={governanceService.listAudit}
        counts={governanceService.auditCounts}
        searchPlaceholder="Search actor, action, record or correlation ID…"
        filters={[{ key: 'module', label: 'Module', options: [{ value: 'ALL', label: 'All modules' }, ...AUDIT_MODULES.map((m) => ({ value: m, label: m }))] }]}
        columns={[
          { key: 'at', header: 'Time', primary: true, cell: (e) => formatDateTime(e.at) },
          { key: 'actor', header: 'Actor and role', mobile: 'subtitle', cell: (e) => <Stacked main={e.actor.name} detail={e.actor.roleAtEvent} /> },
          { key: 'action', header: 'Module and action', cell: (e) => <Stacked main={e.action} detail={e.module} /> },
          { key: 'entity', header: 'Record', cell: (e) => <span className="font-mono text-meta">{e.entity.ref}</span> },
          { key: 'outcome', header: 'Outcome', mobile: 'end', cell: (e) => <Badge tone={e.outcome === 'SUCCESS' ? 'success' : 'danger'}>{e.outcome === 'SUCCESS' ? 'Succeeded' : 'Failed'}</Badge> },
        ]}
        onRowOpen={setOpen}
        caption="Audit events"
      />
      {open && (
        <Dialog open onClose={() => setOpen(null)} size="drawer" title={open.action} description={formatDateTime(open.at)}>
          <div className="flex flex-col gap-4">
            <DefinitionList
              columns={1}
              items={[
                { label: 'Actor', value: `${open.actor.name} (${open.actor.roleAtEvent} at the time)` },
                { label: 'Module', value: open.module },
                { label: 'Record', value: `${open.entity.type.toLowerCase()} ${open.entity.ref}` },
                { label: 'Outcome', value: open.outcome === 'SUCCESS' ? 'Succeeded' : `Failed${open.detail ? `: ${open.detail}` : ''}` },
                { label: 'IP address', value: open.ip },
                { label: 'Correlation ID', value: <span className="font-mono text-meta">{open.correlationId}</span> },
              ]}
            />
            {open.changes.length > 0 && (
              <div>
                <h3 className="mb-2 text-body font-medium text-fg">Changes</h3>
                <ul className="flex flex-col gap-1 text-body">
                  {open.changes.map((c) => (
                    <li key={c.field}>
                      {c.field}: <span className="text-muted line-through">{c.before}</span> → {c.after}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </Dialog>
      )}
    </>
  );
}

// --------------------------------------------------------------------------- security (93)

const MFA_LABELS = { ENABLED: 'Enabled', NOT_SET_UP: 'Not set up' };

/** Security and active sessions, design 93. The last active owner cannot be suspended. */
export function SecuritySessionsView() {
  const { toast } = useToast();
  const [reloadKey, setReloadKey] = useState(0);
  const [open, setOpen] = useState(null);
  useLayoutEffect(() => () => setOpen(null), []);
  const list = useResource(() => governanceService.listSecurity(), [reloadKey]);
  const reload = () => setReloadKey((k) => k + 1);
  const alerts = (list.data ?? []).filter((p) => p.alerts.length);
  const current = open && list.data?.find((p) => p.id === open);
  return (
    <>
      <GovernanceNav />
      <PageHeader eyebrow="Roles and access" title="Security and sessions" description="Two-step sign-in, active sessions and alerts. Two-step sign-in is planned; the backend does not offer it yet." />
      {alerts.map((p) => (
        <div key={p.id} role="alert" className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-md border border-warning/40 bg-warning-soft p-3 text-body text-fg">
          <span className="flex items-center gap-2">
            <ShieldAlert aria-hidden className="size-4 text-warning" />
            {p.name}: {p.alerts.join('; ')}
          </span>
          <Button
            size="sm"
            variant="ghost"
            icon={X}
            onClick={async () => {
              await governanceService.dismissAlerts(p.id);
              reload();
            }}
          >
            Dismiss
          </Button>
        </div>
      ))}
      <DataTable
        caption="Staff security"
        rows={list.data}
        error={list.error}
        onRetry={list.reload}
        onRowOpen={(p) => setOpen(p.id)}
        columns={[
          { key: 'name', header: 'Staff member', primary: true, cell: (p) => <Stacked main={p.name} detail={p.email} /> },
          { key: 'mfa', header: 'Two-step sign-in', cell: (p) => <Badge tone={p.mfa === 'ENABLED' ? 'success' : 'warning'}>{MFA_LABELS[p.mfa]}</Badge> },
          { key: 'account', header: 'Account', mobile: 'end', cell: (p) => (p.invitationPending ? <Badge tone="info">Invitation pending</Badge> : p.suspended ? <Badge tone="danger">Suspended</Badge> : <Badge tone="success">Active</Badge>) },
          { key: 'login', header: 'Last sign-in', mobile: 'subtitle', cell: (p) => (p.lastLoginAt ? formatDateTime(p.lastLoginAt) : 'Never') },
          { key: 'sessions', header: 'Sessions', align: 'right', cell: (p) => p.sessions.length },
          { key: 'alerts', header: 'Alerts', align: 'right', cell: (p) => p.alerts.length },
        ]}
      />
      {current && (
        <Dialog open onClose={() => setOpen(null)} size="drawer" title={current.name} description={current.email}>
          <div className="flex flex-col gap-4">
            <h3 className="text-body font-medium text-fg">Active sessions</h3>
            {current.sessions.length ? (
              <ul className="flex flex-col gap-2">
                {current.sessions.map((sess) => (
                  <li key={sess.id} className="flex items-center justify-between gap-3 rounded-md border border-border p-3">
                    <span className="flex flex-col">
                      <span className="text-body text-fg">
                        {sess.device}
                        {sess.current && ' (this session)'}
                      </span>
                      <span className="text-meta text-muted">
                        {sess.place} · last seen {formatDateTime(sess.lastSeenAt)}
                      </span>
                    </span>
                    {!sess.current && (
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={LogOut}
                        onClick={async () => {
                          await governanceService.revokeSession(current.id, sess.id);
                          toast({ title: 'Session signed out', tone: 'success' });
                          reload();
                        }}
                      >
                        Sign out
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-caption text-muted">No active sessions.</p>
            )}
            <div className="flex flex-wrap gap-2">
              {current.sessions.some((x) => !x.current) && (
                <Button
                  variant="secondary"
                  onClick={async () => {
                    await governanceService.revokeAllSessions(current.id);
                    toast({ title: 'Other sessions signed out', tone: 'success' });
                    reload();
                  }}
                >
                  Sign out everywhere else
                </Button>
              )}
              {!current.invitationPending && (
                <SuspendButton person={current} onDone={reload} />
              )}
              <Button variant="ghost" href={`/admin-profile?id=${current.id}`}>
                Open profile
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}

function SuspendButton({ person, onDone }) {
  const { toast } = useToast();
  const [error, setError] = useState(null);
  return (
    <>
      <Button
        variant={person.suspended ? 'secondary' : 'danger'}
        onClick={async () => {
          setError(null);
          try {
            await governanceService.setSuspended(person.id, !person.suspended);
            toast({ title: person.suspended ? `${person.name} reactivated` : `${person.name} suspended`, tone: 'success' });
            onDone();
          } catch (e) {
            setError(errorMessage(e));
          }
        }}
      >
        {person.suspended ? 'Reactivate' : 'Suspend'}
      </Button>
      {error && (
        <p role="alert" className="w-full text-body text-danger">
          {error}
        </p>
      )}
    </>
  );
}

// --------------------------------------------------------------------------- admin profile (88)

const PROFILE_TABS = [
  { value: 'overview', label: 'Overview' },
  { value: 'permissions', label: 'Effective permissions' },
  { value: 'requests', label: 'Submitted requests' },
  { value: 'reviews', label: 'Reviews' },
  { value: 'access', label: 'Temporary access' },
  { value: 'activity', label: 'Activity' },
  { value: 'security', label: 'Security' },
];

/** Admin 360 profile, design 88. `?id=` picks a staff user; without it, your own profile. */
export function AdminProfileView() {
  const router = useRouter();
  const id = useSearchParams().get('id');
  const people = useResource(() => governanceService.people(), []);
  const profile = useResource(() => governanceService.profile(id), [id]);
  const [tab, setTab] = useState('overview');
  const p = profile.data;
  return (
    <>
      <GovernanceNav />
      {!p ? (
        profile.error ? (
          <EmptyState title="Staff user not found" description={errorMessage(profile.error)} />
        ) : (
          <ListSkeleton rows={5} />
        )
      ) : (
        <>
          <PageHeader
            eyebrow="Admin profile"
            title={p.name}
            description={`${p.email} · ${p.roles.map((r) => r.name).join(', ') || 'No role'}`}
            actions={
              <SelectField
                label="Staff member"
                hideLabel
                value={p.id}
                onChange={(e) => router.replace(`/admin-profile?id=${e.target.value}`)}
                options={(people.data ?? []).map((x) => ({ value: x.id, label: x.name }))}
              />
            }
          />
          <KpiGrid
            label="Access summary"
            data={p}
            className="mb-5"
            cards={[
              { id: 'roles', label: 'Roles', tone: 'accent', value: (d) => d.roles.length },
              { id: 'perms', label: 'Effective permissions', value: (d) => d.permissions.length },
              { id: 'grants', label: 'Temporary grants', value: (d) => d.grants.filter((g) => g.status === 'ACTIVE').length, caption: () => 'Active' },
              { id: 'sessions', label: 'Active sessions', tone: 'signature', value: (d) => d.security.sessions.length },
            ]}
          />
          <Tabs tabs={PROFILE_TABS} value={tab} onChange={setTab} ariaLabel="Profile sections" variant="underline" className="mb-4" />
          {tab === 'overview' && (
            <div className="grid gap-4 lg:grid-cols-2">
              <Panel title="Roles and temporary grants">
                <ul className="flex flex-col gap-2 text-body">
                  {p.roles.map((r) => (
                    <li key={r.id} className="flex items-center justify-between gap-2">
                      {r.name} <Badge>{r.expiresAt ? `Until ${formatDateTime(r.expiresAt)}` : 'Permanent'}</Badge>
                    </li>
                  ))}
                  {p.grants
                    .filter((g) => g.status === 'ACTIVE')
                    .map((g) => (
                      <li key={g.id} className="flex items-center justify-between gap-2">
                        {g.role.name} ({g.number}) <Badge tone="warning">Until {formatDateTime(g.expiresAt)}</Badge>
                      </li>
                    ))}
                </ul>
              </Panel>
              <Panel title="Recent activity">
                <Timeline label="Recent activity" items={p.activity.slice(0, 5).map((e) => ({ label: e.action, meta: formatDateTime(e.at), detail: e.entity.ref }))} />
                <Button variant="ghost" size="sm" href="/audit-logs" className="mt-2">
                  {p.activityCount} events in the audit log
                </Button>
              </Panel>
            </div>
          )}
          {tab === 'permissions' && (
            <DataTable
              caption="Effective permissions"
              rows={p.permissions}
              rowKey={(x) => x.key}
              columns={[
                { key: 'key', header: 'Permission', primary: true, cell: (x) => <span className="font-mono text-meta">{x.key}</span> },
                { key: 'source', header: 'From', mobile: 'subtitle', cell: (x) => x.source },
                { key: 'kind', header: 'Kind', mobile: 'end', cell: (x) => (x.temporary ? <Badge tone="warning">Temporary until {formatDateTime(x.expiresAt)}</Badge> : <Badge>Role</Badge>) },
              ]}
              empty={{ title: 'No permissions' }}
            />
          )}
          {tab === 'requests' && <RequestList rows={p.requests} empty="No requests submitted." />}
          {tab === 'reviews' && <RequestList rows={p.reviews} empty="No requests reviewed." />}
          {tab === 'access' && (
            <DataTable
              caption="Temporary access"
              rows={p.grants}
              columns={[
                { key: 'number', header: 'Grant', primary: true, cell: (g) => `${g.number} · ${g.role.name}` },
                { key: 'expires', header: 'Expires', mobile: 'subtitle', cell: (g) => formatDateTime(g.expiresAt) },
                { key: 'status', header: 'Status', mobile: 'end', cell: (g) => <StatusBadge status={g.status} /> },
              ]}
              empty={{ title: 'No temporary access' }}
            />
          )}
          {tab === 'activity' && (
            <Panel title="Activity">
              <Timeline label="Activity" items={p.activity.map((e) => ({ label: `${e.action} · ${e.module}`, meta: formatDateTime(e.at), detail: e.outcome === 'FAILED' ? `Failed: ${e.detail}` : e.entity.ref }))} />
            </Panel>
          )}
          {tab === 'security' && (
            <Panel title="Security">
              <DefinitionList
                columns={1}
                items={[
                  { label: 'Two-step sign-in', value: MFA_LABELS[p.security.mfa] },
                  { label: 'Last sign-in', value: p.security.lastLoginAt ? formatDateTime(p.security.lastLoginAt) : 'Never' },
                  { label: 'Active sessions', value: p.security.sessions.map((s) => `${s.device}, ${s.place}`).join('; ') || 'None' },
                ]}
              />
              <Link href="/security-sessions" className="mt-3 inline-flex min-h-11 items-center text-body text-fg underline underline-offset-2">
                Manage sessions
              </Link>
            </Panel>
          )}
        </>
      )}
    </>
  );
}

function RequestList({ rows, empty }) {
  return (
    <DataTable
      caption="Requests"
      rows={rows}
      empty={{ title: empty }}
      columns={[
        { key: 'number', header: 'Request', primary: true, cell: (r) => <Stacked main={r.number} detail={CATEGORY_LABELS[r.category]} /> },
        { key: 'who', header: 'Requested by', mobile: 'subtitle', cell: (r) => r.requester.name },
        { key: 'submitted', header: 'Submitted', cell: (r) => formatDateTime(r.submittedAt) },
        { key: 'status', header: 'Status', mobile: 'end', cell: (r) => <RequestStatus status={r.status} /> },
      ]}
    />
  );
}
