'use client';

import { Bell, CheckCheck, Pencil, Plus, Save } from 'lucide-react';
import Link from 'next/link';
import { useLayoutEffect, useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import { ActionDialog } from '@/components/screens/ActionDialog';
import { RecordHeader, RecordLoader } from '@/components/screens/RecordScreen';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { DataTable, Stacked } from '@/components/ui/DataTable';
import { SelectField, TextArea, TextField } from '@/components/ui/Field';
import { KpiGrid } from '@/components/ui/KpiCards';
import { Panel } from '@/components/ui/Panel';
import { EmptyState, ListSkeleton } from '@/components/ui/States';
import { Tabs } from '@/components/ui/Tabs';
import { errorMessage } from '@/lib/api/errors';
import { cn } from '@/lib/cn';
import { formatDate, formatDateTime } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { DEPARTMENTS, supportService } from '@/lib/services/support';

import { AVAILABILITY_LABELS, duration, PRIORITY_LABELS, PriorityBadge, SlaCell, SupportNav, TicketStatus } from './shared';

// ---------------------------------------------------------------------- agents (191)

/** Support agent management, design 191. Agents are staff users with support access. */
export function AgentsView() {
  const agents = useResource(() => supportService.listAgents(), []);
  return (
    <>
      <SupportNav />
      <PageHeader back={{ href: '/support', label: 'Back to support dashboard' }} eyebrow="Support" title="Support agents" description="Workload and availability. Add agents by giving staff a role with support access in Staff and roles." actions={<Button variant="secondary" href="/staff">Staff</Button>} />
      {agents.data ? (
        <div className="relative overflow-x-auto">
          <DataTable
            caption="Support agents"
            rows={agents.data}
            rowHref={(a) => `/support/agents/view?id=${a.id}`}
            columns={[
              { key: 'name', header: 'Agent', primary: true, cell: (a) => <Stacked main={a.name} detail={a.email} /> },
              { key: 'department', header: 'Team', mobile: 'subtitle', cell: (a) => a.department },
              { key: 'availability', header: 'Availability', mobile: 'end', cell: (a) => <StatusBadge status={a.availability} label={AVAILABILITY_LABELS[a.availability]} /> },
              { key: 'active', header: 'Active', align: 'right', cell: (a) => `${a.active} of ${a.maxActive}` },
              { key: 'urgent', header: 'Urgent', align: 'right', cell: (a) => a.urgent },
            ]}
          />
        </div>
      ) : (
        <ListSkeleton rows={4} />
      )}
    </>
  );
}

const AGENT_CARDS = [
  { id: 'active', label: 'Active tickets', tone: 'accent', value: (d) => d.active, caption: (d) => `${d.urgent} urgent` },
  { id: 'resolved', label: 'Resolved', value: (d) => d.resolved, caption: (d) => (d.slaRate == null ? 'No SLA data' : `${d.slaRate}% within SLA`) },
  { id: 'response', label: 'Average first response', value: (d) => duration(d.avgResponse) },
  { id: 'csat', label: 'Satisfaction', tone: 'signature', value: (d) => (d.satisfaction ? `${d.satisfaction} / 5` : null), caption: (d) => `${d.ratings} ratings` },
];

/** Agent details, design 215. */
export function AgentDetail() {
  return (
    <RecordLoader get={supportService.getAgent} backHref="/support/agents" backLabel="Support agents" noun="Agent">
      {(a) => <AgentBody key={a.id} initial={a} />}
    </RecordLoader>
  );
}

function AgentBody({ initial }) {
  const { toast } = useToast();
  const [agent, setAgent] = useState(initial);
  return (
    <>
      <RecordHeader
        backHref="/support/agents"
        backLabel="Support agents"
        eyebrow={agent.department}
        title={agent.name}
        badges={<StatusBadge status={agent.availability} label={AVAILABILITY_LABELS[agent.availability]} />}
        meta={<p className="text-caption text-muted">{agent.email} · {agent.role}</p>}
        actions={
          <SelectField
            label="Availability"
            hideLabel
            value={agent.availability}
            onChange={async (e) => {
              const next = await supportService.setAvailability(agent.id, e.target.value);
              setAgent((a) => ({ ...a, availability: next.availability }));
              toast({ title: `${agent.name} is now ${AVAILABILITY_LABELS[next.availability].toLowerCase()}`, tone: 'success' });
            }}
            options={Object.entries(AVAILABILITY_LABELS).map(([value, label]) => ({ value, label }))}
          />
        }
      />
      <KpiGrid label="Agent figures" cards={AGENT_CARDS} data={agent} className="mb-5" />
      <Panel title="Open tickets" flush>
        {agent.tickets.length ? (
          <div className="relative overflow-x-auto">
            <DataTable
              caption={`Open tickets for ${agent.name}`}
              rows={agent.tickets}
              rowHref={(t) => `/support/tickets/view?id=${t.id}`}
              columns={[
                { key: 'number', header: 'Ticket', primary: true, cell: (t) => <Stacked main={t.number} detail={t.subject} /> },
                { key: 'priority', header: 'Priority', cell: (t) => <PriorityBadge priority={t.priority} /> },
                { key: 'status', header: 'Status', mobile: 'end', cell: (t) => <TicketStatus status={t.status} /> },
                { key: 'sla', header: 'SLA', cell: (t) => <SlaCell sla={t.sla} /> },
              ]}
            />
          </div>
        ) : (
          <EmptyState title="No assigned tickets" description={`${agent.name} has no open tickets.`} />
        )}
      </Panel>
    </>
  );
}

// ---------------------------------------------------------------------- categories (192, 216)

/** Ticket category management, design 192, with the add or edit popup (216). */
export function TicketCategoriesView() {
  const [reloadKey, setReloadKey] = useState(0);
  const [editing, setEditing] = useState(null);
  useLayoutEffect(() => () => setEditing(null), []);
  const list = useResource(() => supportService.listCategories(), [reloadKey]);
  return (
    <>
      <SupportNav />
      <PageHeader
        back={{ href: '/support', label: 'Back to support dashboard' }}
        eyebrow="Support"
        title="Ticket categories"
        description="Categories route new tickets to a default team. Inactive categories stay on old tickets but cannot be chosen for new ones."
        actions={
          <Button icon={Plus} onClick={() => setEditing({ name: '', department: DEPARTMENTS[0], subcategories: [], status: 'ACTIVE' })}>
            Add category
          </Button>
        }
      />
      {list.data ? (
        <div className="relative overflow-x-auto">
          <DataTable
            caption="Ticket categories"
            rows={list.data}
            onRowOpen={setEditing}
            columns={[
              { key: 'name', header: 'Category', primary: true, cell: (c) => <Stacked main={c.name} detail={c.subcategories.join(' · ')} /> },
              { key: 'department', header: 'Default team', mobile: 'subtitle', cell: (c) => c.department },
              { key: 'open', header: 'Open', align: 'right', cell: (c) => c.open },
              { key: 'tickets', header: 'All tickets', align: 'right', cell: (c) => c.tickets },
              { key: 'status', header: 'Status', mobile: 'end', cell: (c) => <StatusBadge status={c.status} /> },
            ]}
          />
        </div>
      ) : (
        <ListSkeleton rows={8} />
      )}
      {editing && <CategoryDialog key={editing.id ?? 'new'} category={editing} onClose={() => setEditing(null)} onSaved={() => setReloadKey((k) => k + 1)} />}
    </>
  );
}

function CategoryDialog({ category, onClose, onSaved }) {
  const [form, setForm] = useState({ ...category, subText: category.subcategories.join('\n') });
  return (
    <ActionDialog
      open
      onClose={onClose}
      title={category.id ? `Edit ${category.name}` : 'Add ticket category'}
      confirmLabel="Save category"
      successMessage="Category saved"
      onConfirm={async () => {
        await supportService.saveCategory({ ...form, subcategories: form.subText.split('\n') });
        onSaved();
      }}
    >
      <TextField label="Category name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
      <SelectField label="Default team" value={form.department} onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))} options={DEPARTMENTS.map((d) => ({ value: d, label: d }))} />
      <TextArea label="Subcategories" rows={4} value={form.subText} onChange={(e) => setForm((f) => ({ ...f, subText: e.target.value }))} hint="One per line" />
      {category.id && <Checkbox checked={form.status === 'ACTIVE'} onChange={(e) => setForm((f) => ({ ...f, status: e.target.checked ? 'ACTIVE' : 'INACTIVE' }))} label="Active (can be chosen for new tickets)" />}
    </ActionDialog>
  );
}

// ---------------------------------------------------------------------- templates (193, 217)

const VARIABLES = ['{{ticket_id}}', '{{customer_name}}', '{{order_ref}}', '{{agent_name}}'];

/** Saved response templates, design 193, with the create popup (217). */
export function TemplatesView() {
  const [reloadKey, setReloadKey] = useState(0);
  const [editing, setEditing] = useState(null);
  useLayoutEffect(() => () => setEditing(null), []);
  const list = useResource(() => supportService.listTemplates(), [reloadKey]);
  const cats = useResource(() => supportService.activeCategories(), []);
  return (
    <>
      <SupportNav />
      <PageHeader
        back={{ href: '/support', label: 'Back to support dashboard' }}
        eyebrow="Support"
        title="Saved responses"
        description="Reusable replies. Variables are filled in from the ticket when an agent inserts the template."
        actions={
          <Button icon={Plus} onClick={() => setEditing({ name: '', category: 'General enquiry', subject: '', body: '', status: 'ACTIVE' })}>
            Create template
          </Button>
        }
      />
      {list.data ? (
        <ul className="grid gap-3 md:grid-cols-2">
          {list.data.map((t) => (
            <li key={t.id}>
              <Panel
                title={t.name}
                description={`${t.category} · updated ${formatDate(t.updatedAt)} by ${t.updatedBy}`}
                actions={
                  <Button variant="ghost" size="sm" icon={Pencil} aria-label={`Edit ${t.name}`} onClick={() => setEditing(t)} />
                }
              >
                <StatusBadge status={t.status} />
                <p className="mt-2 line-clamp-4 text-caption whitespace-pre-line text-muted">{t.body}</p>
              </Panel>
            </li>
          ))}
        </ul>
      ) : (
        <ListSkeleton rows={4} />
      )}
      {editing && <TemplateDialog key={editing.id ?? 'new'} template={editing} categories={cats.data ?? []} onClose={() => setEditing(null)} onSaved={() => setReloadKey((k) => k + 1)} />}
    </>
  );
}

function TemplateDialog({ template, categories, onClose, onSaved }) {
  const [form, setForm] = useState(template);
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  return (
    <ActionDialog
      open
      onClose={onClose}
      size="lg"
      title={template.id ? `Edit ${template.name}` : 'Create response template'}
      confirmLabel="Save template"
      successMessage="Template saved"
      onConfirm={async () => {
        await supportService.saveTemplate(form);
        onSaved();
      }}
    >
      <TextField label="Template name" value={form.name} onChange={(e) => set({ name: e.target.value })} />
      <SelectField label="Category" value={form.category} onChange={(e) => set({ category: e.target.value })} options={categories.map((c) => ({ value: c.name, label: c.name }))} />
      <TextField label="Email subject" value={form.subject} onChange={(e) => set({ subject: e.target.value })} />
      <TextArea label="Message" rows={8} value={form.body} onChange={(e) => set({ body: e.target.value })} hint={`Variables: ${VARIABLES.join(', ')}`} />
      {template.id && <Checkbox checked={form.status === 'ACTIVE'} onChange={(e) => set({ status: e.target.checked ? 'ACTIVE' : 'INACTIVE' })} label="Active (agents can insert it)" />}
    </ActionDialog>
  );
}

// ---------------------------------------------------------------------- settings (194, 218)

/** Support and SLA settings, designs 194 and 218. */
export function SupportSettingsView() {
  const data = useResource(() => supportService.settings(), []);
  return (
    <>
      <SupportNav />
      {data.data ? <SettingsForm key="loaded" initial={data.data} /> : <ListSkeleton rows={6} />}
    </>
  );
}

const HOURS = (m) => Math.round((m / 60) * 10) / 10;

function SettingsForm({ initial }) {
  const { toast } = useToast();
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const setSla = (priority, patch) => set({ sla: form.sla.map((m) => (m.priority === priority ? { ...m, ...patch } : m)) });
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await supportService.saveSettings(form);
      toast({ title: 'Support settings saved', tone: 'success' });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <PageHeader
        back={{ href: '/support', label: 'Back to support dashboard' }}
        eyebrow="Support"
        title="Support and SLA settings"
        description="Targets are counted in UK business hours, Europe/London. Changes apply to new tickets."
        actions={
          <Button icon={Save} loading={busy} onClick={save}>
            Save settings
          </Button>
        }
      />
      {error && (
        <p role="alert" className="mb-4 rounded-md border border-danger/40 bg-danger-soft p-3 text-body text-fg">
          {error}
        </p>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title="Channels and hours">
          <div className="grid gap-4">
            <TextField label="Support email" type="email" value={form.supportEmail} onChange={(e) => set({ supportEmail: e.target.value })} />
            <TextField label="Business hours" value={form.hours} onChange={(e) => set({ hours: e.target.value })} />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label="Auto-close resolved tickets after (days)" type="number" min={1} value={form.autoCloseDays} onChange={(e) => set({ autoCloseDays: Number(e.target.value) })} />
              <TextField label="Attachment limit (MB)" type="number" min={1} value={form.attachmentLimitMb} onChange={(e) => set({ attachmentLimitMb: Number(e.target.value) })} />
            </div>
            <TextField label="Allowed file types" value={form.allowedFileTypes} onChange={(e) => set({ allowedFileTypes: e.target.value })} />
          </div>
        </Panel>
        <Panel title="Assignment and notifications">
          <div className="flex flex-col gap-2">
            <Checkbox checked={form.duplicateLock} onChange={(e) => set({ duplicateLock: e.target.checked })} label="Duplicate acceptance lock" description="Only one agent can accept a new request." />
            <Checkbox checked={form.notifyOnNewTicket} onChange={(e) => set({ notifyOnNewTicket: e.target.checked })} label="Notify available agents about new requests" />
            <Checkbox checked={form.feedbackRequest} onChange={(e) => set({ feedbackRequest: e.target.checked })} label="Ask customers for a rating when a ticket is resolved" />
          </div>
        </Panel>
        <Panel title="SLA targets by priority" description="Hours" className="lg:col-span-2" flush>
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[36rem] text-body">
              <caption className="sr-only">SLA targets</caption>
              <thead className="text-left text-muted">
                <tr className="border-b border-border">
                  <th scope="col" className="px-4 py-3 font-medium">Priority</th>
                  <th scope="col" className="px-4 py-3 font-medium">First response</th>
                  <th scope="col" className="px-4 py-3 font-medium">Resolution</th>
                  <th scope="col" className="px-4 py-3 font-medium">While awaiting customer</th>
                </tr>
              </thead>
              <tbody>
                {form.sla.map((m) => (
                  <tr key={m.priority} className="border-b border-border last:border-0">
                    <th scope="row" className="px-4 py-2 text-left font-medium">
                      {PRIORITY_LABELS[m.priority]}
                    </th>
                    <td className="px-4 py-2">
                      <TextField label={`${PRIORITY_LABELS[m.priority]} first response (hours)`} hideLabel type="number" min={0.25} step={0.25} value={HOURS(m.firstResponse)} onChange={(e) => setSla(m.priority, { firstResponse: Math.round(Number(e.target.value) * 60) })} />
                    </td>
                    <td className="px-4 py-2">
                      <TextField label={`${PRIORITY_LABELS[m.priority]} resolution (hours)`} hideLabel type="number" min={0.5} step={0.5} value={HOURS(m.resolution)} onChange={(e) => setSla(m.priority, { resolution: Math.round(Number(e.target.value) * 60) })} />
                    </td>
                    <td className="px-4 py-2">
                      <Checkbox checked={m.pauseOnCustomer} onChange={(e) => setSla(m.priority, { pauseOnCustomer: e.target.checked })} label="Pause the clock" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------- feedback (219)

/** Customer feedback, design 219. Only ratings customers actually gave. */
export function FeedbackView() {
  const [rating, setRating] = useState('ALL');
  const list = useResource(() => supportService.feedback({ rating }), [rating]);
  const summary = useResource(() => supportService.summary(), []);
  return (
    <>
      <SupportNav />
      <PageHeader back={{ href: '/support', label: 'Back to support dashboard' }} eyebrow="Support" title="Customer feedback" description="Ratings customers gave after a resolution. Nothing is estimated or filled in." />
      <KpiGrid
        label="Feedback summary"
        data={summary.data}
        className="mb-5"
        cards={[
          { id: 'csat', label: 'Average rating', tone: 'signature', value: (d) => (d.satisfaction ? `${d.satisfaction} / 5` : null) },
          { id: 'count', label: 'Ratings collected', value: (d) => d.ratings },
          { id: 'resolved', label: 'Resolved tickets', value: (d) => d.resolved, caption: (d) => `${d.resolved ? Math.round((d.ratings / d.resolved) * 100) : 0}% gave a rating` },
        ]}
        columns={4}
      />
      <Tabs
        tabs={[{ value: 'ALL', label: 'All ratings' }, ...['5', '4', '3', '2', '1'].map((r) => ({ value: r, label: `${r} star${r === '1' ? '' : 's'}` }))]}
        value={rating}
        onChange={setRating}
        ariaLabel="Rating"
        className="mb-4"
      />
      {list.data ? (
        list.data.length ? (
          <ul className="flex flex-col gap-3">
            {list.data.map((f) => (
              <li key={f.id} className="rounded-lg border border-border bg-surface p-4 shadow-card">
                <p className="flex flex-wrap items-center gap-2 text-body">
                  <Link href={`/support/tickets/view?id=${f.id}`} className="font-medium text-fg underline-offset-2 hover:underline">
                    {f.number}
                  </Link>
                  <span className="text-muted">
                    {f.customer.company ?? f.customer.name} · {f.category} · {f.agent ?? 'Unassigned'}
                  </span>
                  <Badge tone={f.rating >= 4 ? 'success' : f.rating === 3 ? 'warning' : 'danger'}>{f.rating} / 5</Badge>
                </p>
                {f.comment && <p className="mt-2 text-body text-fg">“{f.comment}”</p>}
                <p className="mt-1 text-meta text-subtle">{formatDateTime(f.at)}</p>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No feedback" description="No ratings match this filter." />
        )
      ) : (
        <ListSkeleton rows={4} />
      )}
    </>
  );
}

// ---------------------------------------------------------------------- notifications (220)

const NOTIFICATION_TEXT = {
  OVERDUE: (t) => `Overdue: ${t.number} has passed its SLA target`,
  CUSTOMER_REPLY: (t) => `Customer reply: ${t.customer} replied on ${t.number}`,
  ESCALATED: (t) => `Escalated: ${t.number}`,
  NEW_TICKET: (t) => `New request: ${t.number} from ${t.customer}`,
  ASSIGNED: (t) => `Assigned to you: ${t.number}`,
  FEEDBACK: (t) => `New rating on ${t.number}`,
};

/** Support notifications, design 220. */
export function SupportNotificationsView() {
  const { toast } = useToast();
  const [reloadKey, setReloadKey] = useState(0);
  const list = useResource(() => supportService.notifications(), [reloadKey]);
  const unread = (list.data ?? []).filter((n) => !n.read);
  return (
    <>
      <SupportNav />
      <PageHeader
        back={{ href: '/support', label: 'Back to support dashboard' }}
        eyebrow="Support"
        title="Support notifications"
        description="SLA alerts, customer replies, escalations and assignments."
        actions={
          <Button
            variant="secondary"
            icon={CheckCheck}
            disabled={!unread.length}
            onClick={async () => {
              await supportService.markRead(unread.map((n) => n.id));
              toast({ title: 'All marked as read', tone: 'success' });
              setReloadKey((k) => k + 1);
            }}
          >
            Mark all read
          </Button>
        }
      />
      {list.data ? (
        <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface shadow-card">
          {list.data.map((n) => (
            <li key={n.id}>
              <Link
                href={`/support/tickets/view?id=${n.ticket.id}`}
                onClick={() => !n.read && supportService.markRead([n.id])}
                className={cn('flex min-h-11 items-start gap-3 px-4 py-3 hover:bg-surface-2', !n.read && 'bg-primary-soft')}
              >
                <Bell aria-hidden className={cn('mt-0.5 size-4 shrink-0', n.read ? 'text-muted' : 'text-primary-ink')} />
                <span className="flex min-w-0 flex-col">
                  <span className="text-body text-fg">
                    {NOTIFICATION_TEXT[n.kind](n.ticket)}
                    {!n.read && <span className="sr-only"> (unread)</span>}
                  </span>
                  <span className="text-meta text-muted">
                    {n.ticket.subject} · {formatDateTime(n.at)}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <ListSkeleton rows={5} />
      )}
    </>
  );
}

