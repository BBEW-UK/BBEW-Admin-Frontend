'use client';

import { usePathname } from 'next/navigation';

import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';

export const TICKET_LABELS = {
  NEW: 'New',
  ACCEPTED: 'Accepted',
  ASSIGNED: 'Assigned',
  IN_PROGRESS: 'In progress',
  AWAITING_CUSTOMER: 'Awaiting customer',
  AWAITING_INTERNAL: 'Awaiting internal team',
  ESCALATED: 'Escalated',
  RESOLVED: 'Resolved',
  CLOSED: 'Closed',
  REOPENED: 'Reopened',
};
export const PRIORITY_LABELS = { CRITICAL: 'Critical', URGENT: 'Urgent', HIGH: 'High', NORMAL: 'Normal', LOW: 'Low' };
const PRIORITY_TONES = { CRITICAL: 'danger', URGENT: 'danger', HIGH: 'warning', NORMAL: 'neutral', LOW: 'neutral' };
export const CHANNEL_LABELS = { EMAIL: 'Email', PHONE: 'Phone', WEB_FORM: 'Web form', TRADE_PORTAL: 'Trade portal' };
export const AVAILABILITY_LABELS = { AVAILABLE: 'Available', BUSY: 'Busy', OUT_OF_OFFICE: 'Out of office' };

export function TicketStatus({ status }) {
  return <StatusBadge status={status} label={TICKET_LABELS[status]} />;
}

export function PriorityBadge({ priority }) {
  return <Badge tone={PRIORITY_TONES[priority]}>{PRIORITY_LABELS[priority]}</Badge>;
}

/** Minutes as "1h 40m", "45m" or "2d 3h". */
export function duration(minutes) {
  if (minutes == null) return '—';
  const m = Math.abs(Math.round(minutes));
  if (m < 60) return `${m}m`;
  if (m < 1440) return `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`;
  return `${Math.floor(m / 1440)}d${Math.floor((m % 1440) / 60) ? ` ${Math.floor((m % 1440) / 60)}h` : ''}`;
}

/** SLA cell: time left, overdue, paused, met or missed (always as text, never colour alone). */
export function SlaCell({ sla }) {
  if (!sla) return '—';
  switch (sla.state) {
    case 'MET':
      return <Badge tone="success">Met SLA</Badge>;
    case 'MISSED':
      return <Badge tone="neutral">Missed SLA</Badge>;
    case 'PAUSED':
      return <Badge tone="neutral">Paused</Badge>;
    case 'BREACHED':
      return <Badge tone="danger">{duration(sla.minutesLeft)} overdue</Badge>;
    case 'DUE_SOON':
      return <Badge tone="warning">{duration(sla.minutesLeft)} left</Badge>;
    default:
      return <span className="text-caption text-muted">{duration(sla.minutesLeft)} left</span>;
  }
}

const LINKS = [
  { href: '/support', label: 'Dashboard' },
  { href: '/support/tickets', label: 'Tickets' },
  { href: '/support/analytics', label: 'Analytics' },
  { href: '/support/agents', label: 'Agents' },
  { href: '/support/categories', label: 'Categories' },
  { href: '/support/templates', label: 'Templates' },
  { href: '/support/feedback', label: 'Feedback' },
  { href: '/support/notifications', label: 'Notifications' },
  { href: '/support/settings', label: 'Settings' },
];

/** Section links for the support screens. */
export function SupportNav() {
  const pathname = usePathname();
  const current = LINKS.filter((l) => pathname === l.href || pathname.startsWith(`${l.href}/`)).at(-1)?.href;
  return (
    <nav aria-label="Support" className="mb-5 flex gap-1 overflow-x-auto">
      {LINKS.map((l) => (
        <Button key={l.href} href={l.href} size="sm" variant={l.href === current ? 'primary' : 'ghost'} aria-current={l.href === current ? 'page' : undefined}>
          {l.label}
        </Button>
      ))}
    </nav>
  );
}
