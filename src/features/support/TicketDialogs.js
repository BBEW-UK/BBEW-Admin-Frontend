'use client';

import { useLayoutEffect, useState } from 'react';

import { ActionDialog } from '@/components/screens/ActionDialog';
import { StatusBadge } from '@/components/ui/Badge';
import { SelectField, TextArea, TextField } from '@/components/ui/Field';
import { cn } from '@/lib/cn';
import { useResource } from '@/lib/hooks/useResource';
import { DEPARTMENTS, PRIORITIES, supportService } from '@/lib/services/support';

import { AVAILABILITY_LABELS, duration, PRIORITY_LABELS } from './shared';

/** Choose an eligible agent (design 196). Out-of-office agents are shown but cannot be chosen. */
export function AssignDialog({ open, onClose, onAssign, count, current }) {
  const [chosen, setChosen] = useState(current ?? '');
  const [q, setQ] = useState('');
  useLayoutEffect(() => () => setQ(''), []);
  const agents = useResource(() => (open ? supportService.workload() : Promise.resolve([])), [open]);
  const list = (agents.data ?? []).filter((a) => !q || `${a.name} ${a.department}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title={count > 1 ? `Assign ${count} tickets` : 'Assign support agent'}
      confirmLabel="Confirm assignment"
      onConfirm={async () => {
        if (!chosen) throw new Error('Choose an agent.');
        await onAssign(chosen);
      }}
    >
      <TextField label="Search agents" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or department…" />
      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">Agent</legend>
        {list.map((a) => {
          const away = a.availability === 'OUT_OF_OFFICE';
          return (
            <label
              key={a.id}
              className={cn(
                'flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-md border p-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus',
                chosen === a.name ? 'border-primary bg-primary-soft' : 'border-border hover:border-border-strong',
                away && 'cursor-not-allowed opacity-60',
              )}
            >
              <input type="radio" name="agent" value={a.name} checked={chosen === a.name} disabled={away} onChange={() => setChosen(a.name)} className="sr-only" />
              <span className="flex flex-col">
                <span className="text-body text-fg">{a.name}</span>
                <span className="text-meta text-muted">
                  {a.department} · {a.active} active ({a.urgent} urgent)
                </span>
              </span>
              <StatusBadge status={a.availability} label={AVAILABILITY_LABELS[a.availability]} />
            </label>
          );
        })}
      </fieldset>
    </ActionDialog>
  );
}

/** Accept a new request (design 195). The duplicate lock stops two agents accepting it. */
export function AcceptDialog({ open, onClose, ticket, onDone }) {
  const [message, setMessage] = useState('');
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title={`Accept ${ticket.number}`}
      description={`${ticket.subject} · ${PRIORITY_LABELS[ticket.priority]} priority. Accepting assigns it to you and starts the resolution clock.`}
      confirmLabel="Accept and assign to me"
      successMessage="Ticket accepted"
      onConfirm={async () => {
        await supportService.accept(ticket.id, { message });
        setMessage('');
        await onDone();
      }}
    >
      <TextArea label="Acknowledgement to the customer (optional)" rows={3} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={`Thank you ${ticket.customer.name.split(' ')[0]}, we are looking at this now.`} />
    </ActionDialog>
  );
}

const SLA_HINT = { CRITICAL: 60, URGENT: 120, HIGH: 240, NORMAL: 1440, LOW: 2880 };

export function PriorityDialog({ open, onClose, ticket, onDone }) {
  const [priority, setPriority] = useState(ticket.priority);
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title={`Change priority · ${ticket.number}`}
      confirmLabel="Change priority"
      successMessage="Priority updated"
      noteLabel="Reason for the change"
      noteRequired
      onConfirm={async ({ note }) => {
        await supportService.changePriority(ticket.id, { priority, reason: note });
        await onDone();
      }}
    >
      <SelectField label="Priority" value={priority} onChange={(e) => setPriority(e.target.value)} options={PRIORITIES.map((p) => ({ value: p, label: `${PRIORITY_LABELS[p]} (${duration(SLA_HINT[p])} response)` }))} />
    </ActionDialog>
  );
}

export function TransferDialog({ open, onClose, ticket, onDone }) {
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title={`Transfer ${ticket.number}`}
      description="Moves the ticket to another team and sets it to awaiting internal team."
      confirmLabel="Transfer ticket"
      successMessage="Ticket transferred"
      reasons={DEPARTMENTS.filter((d) => d !== ticket.department)}
      reasonLabel="Department"
      noteLabel="Handover notes"
      onConfirm={async ({ reason, note }) => {
        await supportService.transfer(ticket.id, { department: reason, note });
        await onDone();
      }}
    />
  );
}

export function EscalateDialog({ open, onClose, ticket, onDone }) {
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title={`Escalate ${ticket.number}`}
      description="Escalations are recorded in the activity history."
      confirmLabel="Escalate ticket"
      tone="danger"
      successMessage="Ticket escalated"
      reasons={DEPARTMENTS}
      reasonLabel="Escalate to"
      noteLabel="Reason and supporting details"
      noteRequired
      onConfirm={async ({ reason, note }) => {
        await supportService.escalate(ticket.id, { department: reason, reason: note });
        await onDone();
      }}
    />
  );
}

export function RequestInfoDialog({ open, onClose, ticket, onDone }) {
  const [items, setItems] = useState('');
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title="Request more information"
      description="Sends a message and sets the ticket to awaiting customer, which pauses the SLA."
      confirmLabel="Send request"
      successMessage="Request sent; awaiting customer"
      noteLabel="Message to the customer"
      notePlaceholder="Please upload clear photographs of the outer carton and product label."
      onConfirm={async ({ note }) => {
        await supportService.requestInfo(ticket.id, { items, message: note });
        setItems('');
        await onDone();
      }}
    >
      <TextField label="Information needed" value={items} onChange={(e) => setItems(e.target.value)} placeholder="For example: packaging photos" />
    </ActionDialog>
  );
}

export function ResolveDialog({ open, onClose, ticket, onDone }) {
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title={`Resolve ${ticket.number}`}
      description="Resolving does not issue a refund or credit note; those need their own approval."
      confirmLabel="Confirm resolution"
      successMessage="Ticket resolved; customer notified"
      reasons={['Issue resolved', 'Information provided', 'Delivery window updated', 'Replacement arranged', 'Referred to manufacturer', 'No action needed']}
      reasonLabel="Outcome"
      noteLabel="Resolution summary for the customer"
      noteRequired
      onConfirm={async ({ reason, note }) => {
        await supportService.resolve(ticket.id, { outcome: reason, summary: note });
        await onDone();
      }}
    />
  );
}

export function CloseDialog({ open, onClose, ticket, onDone }) {
  const resolved = ticket.status === 'RESOLVED';
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title={`Close ${ticket.number}`}
      description={resolved ? 'The conversation and activity log are kept.' : 'This ticket is not resolved. Critical and urgent tickets must be resolved first; others need an explanation.'}
      confirmLabel="Close ticket"
      successMessage="Ticket closed"
      reasons={resolved ? ['Resolved and confirmed by customer', 'No reply after 7 days'] : ['Duplicate ticket', 'Raised in error', 'Customer withdrew the request']}
      reasonLabel="Reason"
      noteLabel={resolved ? 'Note (optional)' : 'Explanation'}
      noteRequired={!resolved}
      onConfirm={async ({ reason, note }) => {
        await supportService.close(ticket.id, { reason, note });
        await onDone();
      }}
    />
  );
}

export function ReopenDialog({ open, onClose, ticket, onDone }) {
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title={`Reopen ${ticket.number}`}
      description="Every message and the earlier resolution are kept."
      confirmLabel="Reopen ticket"
      successMessage="Ticket reopened"
      noteLabel="Reason for reopening"
      noteRequired
      onConfirm={async ({ note }) => {
        await supportService.reopen(ticket.id, { reason: note });
        await onDone();
      }}
    />
  );
}
