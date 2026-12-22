'use client';

import { Inbox, Plus } from 'lucide-react';
import Link from 'next/link';

import { PageHeader } from '@/components/layout/PageHeader';
import { ExportButton } from '@/components/screens/ExportDialog';
import { Button } from '@/components/ui/Button';
import { ColumnChart, MeterList } from '@/components/ui/Charts';
import { KpiGrid } from '@/components/ui/KpiCards';
import { Panel } from '@/components/ui/Panel';
import { Skeleton } from '@/components/ui/States';
import { useResource } from '@/lib/hooks/useResource';
import { supportService } from '@/lib/services/support';

import { AVAILABILITY_LABELS, duration, PRIORITY_LABELS, PriorityBadge, SlaCell, SupportNav } from './shared';

const DASHBOARD_CARDS = [
  { id: 'total', label: 'Total tickets', value: (d) => d.total, caption: () => 'All channels' },
  { id: 'new', label: 'New requests', tone: 'accent', value: (d) => d.new, caption: () => 'Awaiting acceptance', href: '/support/tickets?tab=NEW' },
  { id: 'unassigned', label: 'Unassigned', value: (d) => d.unassigned, caption: () => 'Ready for routing', href: '/support/tickets?tab=UNASSIGNED' },
  { id: 'open', label: 'Open tickets', value: (d) => d.open, caption: () => 'Active queue', href: '/support/tickets' },
  { id: 'progress', label: 'In progress', value: (d) => d.inProgress, href: '/support/tickets?tab=IN_PROGRESS' },
  { id: 'customer', label: 'Awaiting customer', value: (d) => d.awaitingCustomer, caption: () => 'SLA paused', href: '/support/tickets?tab=AWAITING_CUSTOMER' },
  { id: 'escalated', label: 'Escalated', value: (d) => d.escalated, href: '/support/tickets?tab=ESCALATED' },
  { id: 'resolved', label: 'Resolved', value: (d) => d.resolved, caption: (d) => `${d.resolutionRate}% resolution rate`, href: '/support/tickets?tab=RESOLVED' },
  { id: 'response', label: 'Average first response', value: (d) => duration(d.avgFirstResponse) },
  { id: 'resolution', label: 'Average resolution', value: (d) => duration(d.avgResolution) },
  { id: 'overdue', label: 'Overdue', value: (d) => d.overdue, caption: () => 'Past SLA target', captionTone: 'danger', href: '/support/tickets?tab=OVERDUE' },
  { id: 'csat', label: 'Satisfaction', tone: 'signature', value: (d) => (d.satisfaction ? `${d.satisfaction} / 5` : null), caption: (d) => `${d.ratings} collected ratings`, href: '/support/feedback' },
];

/** Support operations dashboard, design 179. */
export function SupportDashboard() {
  const summary = useResource(() => supportService.summary(), []);
  const urgent = useResource(() => supportService.urgent(), []);
  const workload = useResource(() => supportService.workload(), []);
  const d = summary.data;
  return (
    <>
      <SupportNav />
      <PageHeader
        eyebrow="Support"
        title="Support operations"
        description="Queue health, SLA risk and agent workload across trade, regular and guest customers."
        actions={
          <>
            <Button variant="secondary" icon={Inbox} href="/support/tickets?tab=NEW">
              New requests{d ? ` (${d.new})` : ''}
            </Button>
            <Button icon={Plus} href="/support/tickets/new">
              Create ticket
            </Button>
          </>
        }
      />
      <KpiGrid label="Support summary" cards={DASHBOARD_CARDS} data={d} error={summary.error} onRetry={summary.reload} initialCount={8} className="mb-5" />
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel
          title="Urgent and at-risk"
          actions={
            <Button variant="ghost" size="sm" href="/support/tickets?tab=OVERDUE">
              View all
            </Button>
          }
        >
          {urgent.data ? (
            urgent.data.length ? (
              <ul className="flex flex-col divide-y divide-border">
                {urgent.data.map((t) => (
                  <li key={t.id}>
                    <Link href={`/support/tickets/view?id=${t.id}`} className="flex min-h-11 flex-col gap-1 py-2 hover:text-primary-ink">
                      <span className="text-body">
                        {t.number} · {t.subject}
                      </span>
                      <span className="flex flex-wrap items-center gap-1.5 text-meta text-muted">
                        {t.customer.company ?? t.customer.name} <PriorityBadge priority={t.priority} /> <SlaCell sla={t.sla} />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-caption text-muted">No urgent or at-risk tickets.</p>
            )
          ) : (
            <Skeleton className="h-48" />
          )}
        </Panel>
        <Panel
          title="Agent workload"
          actions={
            <Button variant="ghost" size="sm" href="/support/agents">
              Manage
            </Button>
          }
        >
          {workload.data ? (
            <MeterList
              label="Active tickets per agent"
              items={workload.data.map((a) => ({ label: a.name, value: a.active, caption: `${AVAILABILITY_LABELS[a.availability]} · ${a.urgent} urgent` }))}
              max={Math.max(...workload.data.map((a) => a.maxActive))}
            />
          ) : (
            <Skeleton className="h-48" />
          )}
        </Panel>
        <Panel
          title="Requests by customer type"
          actions={
            <Button variant="ghost" size="sm" href="/support/analytics">
              Reports
            </Button>
          }
        >
          {d ? <MeterList label="Tickets by customer type" items={d.mix} max={d.total} format={(n) => `${Math.round((n / d.total) * 100)}%`} /> : <Skeleton className="h-48" />}
        </Panel>
      </div>
    </>
  );
}

const ANALYTICS_CARDS = [
  { id: 'total', label: 'Total tickets', value: (d) => d.total },
  { id: 'resolved', label: 'Resolved', value: (d) => d.resolved, caption: (d) => `${d.resolutionRate}% resolved` },
  { id: 'open', label: 'Open', tone: 'accent', value: (d) => d.open },
  { id: 'response', label: 'Average first response', value: (d) => duration(d.avgFirstResponse) },
  { id: 'resolution', label: 'Average resolution', value: (d) => duration(d.avgResolution) },
  { id: 'reopened', label: 'Reopened', value: (d) => d.reopened, caption: (d) => `${d.total ? Math.round((d.reopened / d.total) * 1000) / 10 : 0}% reopen rate` },
  { id: 'overdue', label: 'Overdue', value: (d) => d.overdue, captionTone: 'danger', caption: () => 'Needs escalation' },
  { id: 'csat', label: 'Satisfaction', tone: 'signature', value: (d) => (d.satisfaction ? `${d.satisfaction} / 5` : null), caption: (d) => `${d.ratings} responses` },
];

const analyticsExport = [
  { id: 'ticket', label: 'Tickets', required: true, columns: ['Ticket', 'Subject', 'Category', 'Priority', 'Status', 'Created', 'SLA state'].map((k) => ({ label: k, value: (r) => r[k] })) },
];

/** Support reports and SLA analytics, design 178. */
export function SupportAnalytics() {
  const summary = useResource(() => supportService.summary(), []);
  const data = useResource(() => supportService.analytics(), []);
  const a = data.data;
  return (
    <>
      <SupportNav />
      <PageHeader
        back={{ href: '/support', label: 'Back to support dashboard' }}
        eyebrow="Support"
        title="Support reports and SLA"
        description="Volume, response and resolution against the SLA targets. The mock counts wall-clock time; the API will count UK business hours."
        actions={<ExportButton noun="tickets" fileName="support-report" load={supportService.exportRows} groups={analyticsExport} label="Export report" />}
      />
      <KpiGrid label="Support figures" cards={ANALYTICS_CARDS} data={summary.data} error={summary.error} onRetry={summary.reload} className="mb-5" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Daily ticket volume" description="Last 14 days">
          {a ? <ColumnChart points={a.days} caption="Tickets created per day" /> : <Skeleton className="h-44" />}
        </Panel>
        <Panel title="Tickets by priority">
          {a ? <MeterList label="Tickets by priority" items={a.byPriority.map((p) => ({ ...p, label: PRIORITY_LABELS[p.label] }))} /> : <Skeleton className="h-44" />}
        </Panel>
        <Panel title="Tickets by category and SLA" className="lg:col-span-2">
          {a ? (
            <MeterList
              label="Share of tickets by category"
              items={a.byCategory.map((c) => ({ label: c.name, value: c.count, display: `${c.share}%`, caption: c.slaRate == null ? 'No resolved tickets yet' : `${c.slaRate}% within SLA` }))}
            />
          ) : (
            <Skeleton className="h-64" />
          )}
        </Panel>
      </div>
    </>
  );
}
