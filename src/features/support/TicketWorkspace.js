'use client';

import { ArrowUpRight, Check, FileText, History, Inbox, Lock, Paperclip, RotateCcw, Send, Siren, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { useDialogs } from '@/components/screens/ActionDialog';
import { CustomerTypeBadge } from '@/components/screens/cells';
import { RecordHeader, RecordLoader } from '@/components/screens/RecordScreen';
import { ProductCell } from '@/components/screens/ProductCell';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { Dialog } from '@/components/ui/Dialog';
import { SelectField, TextArea } from '@/components/ui/Field';
import { DefinitionList, Panel, Timeline } from '@/components/ui/Panel';
import { Skeleton } from '@/components/ui/States';
import { Tabs } from '@/components/ui/Tabs';
import { errorMessage } from '@/lib/api/errors';
import { cn } from '@/lib/cn';
import { formatDateTime, formatMoney, humanize } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { supportService } from '@/lib/services/support';

import { CHANNEL_LABELS, PRIORITY_LABELS, PriorityBadge, SlaCell, TicketStatus } from './shared';
import { AcceptDialog, AssignDialog, CloseDialog, EscalateDialog, PriorityDialog, ReopenDialog, RequestInfoDialog, ResolveDialog, TransferDialog } from './TicketDialogs';

/** Ticket workspace, design 176, with the popups and drawers of designs 195–214 and 221. */
export function TicketWorkspace() {
  const params = useSearchParams();
  return (
    <RecordLoader key={params.get('id')} get={supportService.get} backHref="/support/tickets" backLabel="All tickets" noun="Ticket">
      {(t) => <Workspace initial={t} />}
    </RecordLoader>
  );
}

function Workspace({ initial }) {
  const [ticket, setTicket] = useState(initial);
  const [composer, setComposer] = useState({ tab: 'reply', reply: initial.draft ?? '', note: '' });
  const dialogs = useDialogs();
  const { toast } = useToast();
  const refresh = async () => setTicket(await supportService.get(ticket.id));
  const t = ticket;
  const closed = t.status === 'CLOSED';
  const done = ['RESOLVED', 'CLOSED'].includes(t.status);
  const insert = (text) => {
    setComposer((c) => ({ ...c, tab: 'reply', reply: `${c.reply.trimEnd()}${c.reply.trim() ? '\n\n' : ''}${text}` }));
    dialogs.close();
    toast({ title: 'Added to the reply', tone: 'info' });
  };

  return (
    <>
      <RecordHeader
        backHref="/support/tickets"
        backLabel="All tickets"
        eyebrow={`${t.number} · ${t.category.name}`}
        title={t.subject}
        badges={
          <>
            <TicketStatus status={t.status} />
            <PriorityBadge priority={t.priority} />
            <SlaCell sla={t.sla} />
            <CustomerTypeBadge type={t.customer.type} />
          </>
        }
        meta={<p className="text-caption text-muted">Submitted {formatDateTime(t.createdAt)} by {t.customer.name} · {CHANNEL_LABELS[t.channel]}</p>}
        actions={
          <>
            {t.status === 'NEW' && (
              <Button icon={Inbox} onClick={() => dialogs.open('accept')}>
                Accept
              </Button>
            )}
            {!done && (
              <>
                <Button variant="secondary" icon={Siren} onClick={() => dialogs.open('escalate')}>
                  Escalate
                </Button>
                <Button variant={t.status === 'NEW' ? 'secondary' : 'primary'} icon={Check} onClick={() => dialogs.open('resolve')}>
                  Resolve
                </Button>
              </>
            )}
            {done && (
              <Button variant="secondary" icon={RotateCcw} onClick={() => dialogs.open('reopen')}>
                Reopen
              </Button>
            )}
            {!closed && (
              <Button variant="ghost" onClick={() => dialogs.open('close')}>
                Close
              </Button>
            )}
          </>
        }
      />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3 xl:grid-cols-[15rem_minmax(0,1fr)_20rem]">
        <Queue currentId={t.id} />
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-2 xl:col-span-1">
          <Conversation ticket={t} onAttachment={() => dialogs.open('attachments')} />
          {closed ? (
            <p className="rounded-md border border-border bg-surface-2 p-3 text-caption text-muted">This ticket is closed. Reopen it to reply.</p>
          ) : (
            <Composer ticket={t} value={composer} onChange={setComposer} onSent={refresh} />
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-3 lg:grid lg:grid-cols-3 xl:col-span-1 xl:flex">
          <Panel
            title="Customer"
            actions={
              <Button variant="ghost" size="sm" onClick={() => dialogs.open('customer')}>
                Customer 360
              </Button>
            }
          >
            <p className="text-body text-fg">{t.customer.company ?? t.customer.name}</p>
            <p className="text-caption text-muted">
              {t.customer.company ? `${t.customer.name} · ` : ''}
              {t.customer.code}
            </p>
            <p className="text-caption break-all text-muted">{t.customer.email}</p>
          </Panel>
          <LinkedRecords ticket={t} onOpen={dialogs.open} />
          <Panel title="Ownership and actions">
            <DefinitionList
              columns={1}
              items={[
                { label: 'Resolve By', value: t.agent ?? 'Unassigned' },
                { label: 'Team', value: t.department },
                { label: 'Priority', value: PRIORITY_LABELS[t.priority] },
                { label: 'Category', value: `${t.category.name} › ${t.subcategory}` },
              ]}
            />
            {!done && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                <Button size="sm" variant="secondary" icon={UserPlus} onClick={() => dialogs.open('assign')}>
                  {t.agent ? 'Reassign' : 'Assign'}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => dialogs.open('priority')}>
                  Priority
                </Button>
                <Button size="sm" variant="secondary" onClick={() => dialogs.open('transfer')}>
                  Transfer
                </Button>
                <Button size="sm" variant="secondary" onClick={() => dialogs.open('info')}>
                  Request information
                </Button>
              </div>
            )}
            <Button size="sm" variant="ghost" icon={History} className="mt-2" onClick={() => dialogs.open('activity')}>
              Activity history ({t.events.length} events)
            </Button>
          </Panel>
        </div>
      </div>

      <AcceptDialog open={dialogs.is('accept')} onClose={dialogs.close} ticket={t} onDone={refresh} />
      <AssignDialog
        open={dialogs.is('assign')}
        onClose={dialogs.close}
        current={t.agent}
        onAssign={async (agent) => {
          await supportService.assign(t.id, agent);
          toast({ title: `Assigned to ${agent}`, tone: 'success' });
          await refresh();
        }}
      />
      <PriorityDialog key={`p-${t.priority}`} open={dialogs.is('priority')} onClose={dialogs.close} ticket={t} onDone={refresh} />
      <TransferDialog open={dialogs.is('transfer')} onClose={dialogs.close} ticket={t} onDone={refresh} />
      <EscalateDialog open={dialogs.is('escalate')} onClose={dialogs.close} ticket={t} onDone={refresh} />
      <RequestInfoDialog open={dialogs.is('info')} onClose={dialogs.close} ticket={t} onDone={refresh} />
      <ResolveDialog open={dialogs.is('resolve')} onClose={dialogs.close} ticket={t} onDone={refresh} />
      <CloseDialog open={dialogs.is('close')} onClose={dialogs.close} ticket={t} onDone={refresh} />
      <ReopenDialog open={dialogs.is('reopen')} onClose={dialogs.close} ticket={t} onDone={refresh} />
      <CustomerDrawer open={dialogs.is('customer')} onClose={dialogs.close} ticket={t} />
      <RecordDrawer open={dialogs.current?.startsWith?.('record:')} kind={dialogs.current?.slice?.(7)} onClose={dialogs.close} ticket={t} onInsert={insert} onEscalate={() => dialogs.open('escalate')} />
      <SpecDialog open={dialogs.is('specs')} onClose={dialogs.close} product={t.records.product} onInsert={insert} />
      <AttachmentsDialog open={dialogs.is('attachments')} onClose={dialogs.close} attachments={t.attachments} />
      <Dialog open={dialogs.is('activity')} onClose={dialogs.close} size="drawer" title={`Activity history · ${t.number}`} description="Read-only audit trail, Europe/London">
        <Timeline label="Ticket activity" items={t.events.map((e) => ({ label: e.label, meta: `${e.by} · ${formatDateTime(e.at)}` }))} />
      </Dialog>
    </>
  );
}

function Queue({ currentId }) {
  const queue = useResource(() => supportService.queue(), []);
  return (
    <Panel title="Open queue" className="hidden xl:block" bodyClassName="p-0">
      {queue.data ? (
        <ul className="flex max-h-[70vh] flex-col divide-y divide-border overflow-y-auto">
          {queue.data.map((q) => (
            <li key={q.id}>
              <Link
                href={`/support/tickets/view?id=${q.id}`}
                aria-current={q.id === currentId ? 'page' : undefined}
                className={cn('flex min-h-11 flex-col gap-0.5 px-4 py-2.5 hover:bg-surface-2', q.id === currentId && 'bg-primary-soft')}
              >
                <span className="flex items-center justify-between gap-2 text-meta text-muted">
                  {q.number} <PriorityBadge priority={q.priority} />
                </span>
                <span className="truncate text-body text-fg">{q.customer.company ?? q.customer.name}</span>
                <span className="truncate text-meta text-muted">{q.subject}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Skeleton className="m-4 h-64" />
      )}
    </Panel>
  );
}

function Conversation({ ticket: t, onAttachment }) {
  return (
    <Panel
      title="Conversation"
      actions={
        t.attachments.length > 0 && (
          <Button variant="ghost" size="sm" icon={Paperclip} onClick={onAttachment}>
            Attachments ({t.attachments.length})
          </Button>
        )
      }
    >
      <ol className="flex flex-col gap-3" aria-label="Messages">
        {t.messages.map((m) => (
          <li
            key={m.id}
            className={cn(
              'rounded-md border p-3',
              m.kind === 'NOTE' ? 'border-warning/40 bg-warning-soft' : m.kind === 'AGENT' ? 'ml-4 border-border bg-surface-2 sm:ml-10' : 'mr-4 border-border bg-surface sm:mr-10',
            )}
          >
            <p className="mb-1 flex flex-wrap items-center gap-1.5 text-meta text-muted">
              {m.kind === 'NOTE' && <Lock aria-hidden className="size-3.5" />}
              <span className="font-semibold text-fg">{m.author}</span>
              {m.kind === 'NOTE' ? 'Internal note, hidden from the customer' : m.kind === 'AGENT' ? 'Agent' : 'Customer'} · {formatDateTime(m.at)}
            </p>
            <p className="text-body whitespace-pre-line text-fg">{m.body}</p>
          </li>
        ))}
      </ol>
      {t.resolution && (
        <p className="mt-3 rounded-md border border-success/40 bg-success-soft p-3 text-body text-fg">
          Resolved: {t.resolution.outcome}. {t.resolution.summary}
        </p>
      )}
    </Panel>
  );
}

function Composer({ ticket: t, value, onChange, onSent }) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const [mention, setMention] = useState('');
  const templates = useResource(() => supportService.listTemplates(), []);
  const agents = useResource(() => supportService.workload(), []);
  const set = (patch) => onChange((c) => ({ ...c, ...patch }));
  const run = async (key, fn, message) => {
    setBusy(key);
    setError(null);
    try {
      await fn();
      toast({ title: message, tone: 'success' });
      await onSent();
    } catch (e) {
      setError(errorMessage(e));
      if (key !== 'draft' && value.reply.trim()) supportService.saveDraft(t.id, value.reply);
    } finally {
      setBusy(null);
    }
  };
  return (
    <Panel title="Respond">
      <Tabs
        tabs={[
          { value: 'reply', label: 'Reply to customer' },
          { value: 'note', label: 'Internal note' },
        ]}
        value={value.tab}
        onChange={(tab) => set({ tab })}
        ariaLabel="Composer"
        variant="underline"
        className="mb-3"
      />
      {value.tab === 'reply' ? (
        <div className="flex flex-col gap-3">
          <SelectField
            label="Insert a saved response"
            value=""
            onChange={async (e) => {
              if (!e.target.value) return;
              const text = await supportService.renderTemplate(e.target.value, t.id);
              set({ reply: `${value.reply.trimEnd()}${value.reply.trim() ? '\n\n' : ''}${text}` });
            }}
            options={[{ value: '', label: 'Choose a template…' }, ...(templates.data ?? []).filter((x) => x.status === 'ACTIVE').map((x) => ({ value: x.id, label: `${x.name} · ${x.category}` }))]}
          />
          <TextArea label="Reply" rows={6} value={value.reply} onChange={(e) => set({ reply: e.target.value })} placeholder="Write the customer reply…" />
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="ghost"
              loading={busy === 'draft'}
              disabled={!value.reply.trim()}
              onClick={async () => {
                setBusy('draft');
                await supportService.saveDraft(t.id, value.reply);
                setBusy(null);
                toast({ title: 'Draft saved', tone: 'success' });
              }}
            >
              Save draft
            </Button>
            <Button variant="secondary" loading={busy === 'await'} onClick={() => run('await', () => supportService.reply(t.id, { body: value.reply, awaitCustomer: true }).then(() => set({ reply: '' })), 'Reply sent; awaiting customer')}>
              Send and await customer
            </Button>
            <Button icon={Send} loading={busy === 'send'} onClick={() => run('send', () => supportService.reply(t.id, { body: value.reply }).then(() => set({ reply: '' })), 'Reply sent')}>
              Send reply
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="flex items-center gap-1.5 text-caption text-muted">
            <Lock aria-hidden className="size-4" /> Staff only. Never visible to the customer.
          </p>
          <SelectField label="Mention a team member" value={mention} onChange={(e) => setMention(e.target.value)} options={[{ value: '', label: 'No mention' }, ...(agents.data ?? []).map((a) => ({ value: a.name, label: a.name }))]} />
          <TextArea label="Note" rows={4} value={value.note} onChange={(e) => set({ note: e.target.value })} placeholder="Investigation notes…" />
          <div className="flex justify-end">
            <Button
              loading={busy === 'note'}
              onClick={() =>
                run(
                  'note',
                  () =>
                    supportService.addNote(t.id, { body: value.note, mentions: mention ? [mention] : [] }).then(() => {
                      set({ note: '' });
                      setMention('');
                    }),
                  'Internal note added',
                )
              }
            >
              Add internal note
            </Button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-3 text-body text-danger">
          {error} Your draft is kept.
        </p>
      )}
    </Panel>
  );
}

function LinkedRecords({ ticket: t, onOpen }) {
  const r = t.records;
  const rows = [
    r.order && { kind: 'order', label: `Order ${r.order.orderNumber}`, detail: `${formatMoney(r.order.totalIncVat)} · ${humanize(r.order.status)}` },
    r.order?.delivery.trackingNumber && { kind: 'delivery', label: `${r.order.delivery.carrier} tracking`, detail: r.order.delivery.trackingNumber },
    r.invoice && { kind: 'invoice', label: `Invoice ${r.invoice.number}`, detail: r.payment ? `${r.payment.provider} · ${humanize(r.payment.status)}` : 'No card or PayPal payment' },
    r.quotation && { kind: 'quotation', label: `Quotation ${r.quotation.number}`, detail: humanize(r.quotation.status) },
    (r.return || r.refund || r.creditNote) && { kind: 'returns', label: 'Return, refund and credit', detail: [r.return?.number, r.refund?.number, r.creditNote?.number].filter(Boolean).join(' · ') },
    r.product && { kind: 'product', label: r.product.name, detail: r.product.sku },
  ].filter(Boolean);
  return (
    <Panel title="Linked records">
      {rows.length ? (
        <ul className="flex flex-col divide-y divide-border">
          {rows.map((x) => (
            <li key={x.kind}>
              <button
                type="button"
                onClick={() => onOpen(x.kind === 'product' ? 'specs' : `record:${x.kind}`)}
                className="flex min-h-11 w-full items-center justify-between gap-2 py-2 text-left hover:text-link"
              >
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-body">{x.label}</span>
                  <span className="truncate text-meta text-muted">{x.detail}</span>
                </span>
                <ArrowUpRight aria-hidden className="size-4 shrink-0 text-muted" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-caption text-muted">No order, invoice or product linked.</p>
      )}
    </Panel>
  );
}

/** Customer 360 drawer, design 199. */
function CustomerDrawer({ open, onClose, ticket: t }) {
  const c = t.customer360;
  const profile = c.type === 'GUEST' ? `/guests/view?id=${c.id}` : `/customers?open=${c.id}`;
  return (
    <Dialog open={open} onClose={onClose} size="drawer" title={c.company ?? c.name} description={`${c.code} · ${c.email}`}>
      <div className="flex flex-col gap-4">
        <CustomerTypeBadge type={c.type} />
        <DefinitionList
          columns={1}
          items={[
            { label: 'Contact', value: `${c.name}${c.phone ? ` · ${c.phone}` : ''}` },
            { label: 'Orders', value: c.orders },
            { label: 'Most recent order', value: c.recentOrder ? `${c.recentOrder.orderNumber} · ${formatMoney(c.recentOrder.totalIncVat)} · ${humanize(c.recentOrder.paymentStatus)}` : 'None' },
            { label: 'Open quotations', value: c.openQuotations },
            ...(c.vatNumber ? [{ label: 'VAT number', value: c.vatNumber }] : []),
          ]}
        />
        <div>
          <h3 className="mb-2 text-h5 text-fg">Previous tickets</h3>
          {c.previousTickets.length ? (
            <ul className="flex flex-col gap-1">
              {c.previousTickets.map((x) => (
                <li key={x.id} className="flex items-center justify-between gap-2 text-body">
                  <Link href={`/support/tickets/view?id=${x.id}`} className="min-w-0 truncate text-fg underline-offset-2 hover:underline" onClick={onClose}>
                    {x.number} · {x.subject}
                  </Link>
                  <TicketStatus status={x.status} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-caption text-muted">No other tickets.</p>
          )}
        </div>
        <Button variant="secondary" href={profile}>
          Open customer profile
        </Button>
      </div>
    </Dialog>
  );
}

/** Linked record drawers, designs 200 and 203–206. Actions add text to the reply, never move money. */
function RecordDrawer({ open, kind, onClose, ticket: t, onInsert, onEscalate }) {
  const r = t.records;
  if (!open || !kind) return null;
  const titles = { order: `Order ${r.order?.orderNumber}`, delivery: 'Delivery and courier', invoice: `Invoice ${r.invoice?.number}`, quotation: `Quotation ${r.quotation?.number}`, returns: 'Return, refund and credit note' };
  let body = null;
  if (kind === 'order' && r.order) {
    body = (
      <>
        <DefinitionList
          columns={1}
          items={[
            { label: 'Placed', value: formatDateTime(r.order.placedAt) },
            { label: 'Order status', value: <StatusBadge status={r.order.status} /> },
            { label: 'Payment', value: <StatusBadge status={r.order.paymentStatus} /> },
            { label: 'Total inc VAT', value: formatMoney(r.order.totalIncVat) },
            { label: 'Delivery', value: `${r.order.delivery.carrier ?? 'Collection'} · ${r.order.delivery.service}` },
            { label: 'Address', value: [r.order.delivery.address.name, r.order.delivery.address.line1, r.order.delivery.address.line2, r.order.delivery.address.town, r.order.delivery.address.postcode].filter(Boolean).join(', ') },
          ]}
        />
        <ul className="flex flex-col gap-2 text-body">
          {r.order.items.map((i) => (
            <li key={i.sku}>
              <ProductCell name={`${i.quantity} × ${i.name}`} sku={i.sku} src={i.imageUrl} />
            </li>
          ))}
        </ul>
        <Button variant="secondary" href={`/orders/view?id=${r.order.id}`}>
          Open order
        </Button>
      </>
    );
  } else if (kind === 'delivery' && r.order) {
    body = (
      <>
        <DefinitionList
          columns={1}
          items={[
            { label: 'Carrier', value: `${r.order.delivery.carrier} · ${r.order.delivery.service}` },
            { label: 'Tracking number', value: r.order.delivery.trackingNumber },
            { label: 'Fulfilment status', value: <StatusBadge status={r.order.fulfilmentStatus} /> },
            { label: 'Estimated', value: r.order.delivery.estimatedAt ? formatDateTime(r.order.delivery.estimatedAt) : '—' },
          ]}
        />
        <p className="text-caption text-muted">Carrier events only. There is no live GPS position.</p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => onInsert(`Your ${r.order.delivery.carrier} tracking number is ${r.order.delivery.trackingNumber}.`)}>Add tracking to reply</Button>
          <Button variant="secondary" href={`/orders/delivery?q=${r.order.orderNumber}`}>
            Open delivery
          </Button>
        </div>
      </>
    );
  } else if (kind === 'invoice' && r.invoice) {
    body = (
      <>
        <DefinitionList
          columns={1}
          items={[
            { label: 'Invoice total', value: formatMoney(r.invoice.totalIncVat) },
            { label: 'Due', value: r.invoice.dueAt ? formatDateTime(r.invoice.dueAt) : '—' },
            ...(r.payment ? [{ label: 'Payment', value: `${r.payment.provider} ${r.payment.reference} · ${formatMoney(r.payment.amount)}` }, { label: 'Payment status', value: <StatusBadge status={r.payment.status} /> }] : []),
          ]}
        />
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => onInsert(`A copy of VAT invoice ${r.invoice.number} is attached.`)}>Attach invoice to reply</Button>
          {r.payment && (
            <Button variant="secondary" onClick={() => onInsert(`Your payment receipt for ${formatMoney(r.payment.amount)} (${r.payment.reference}) is attached.`)}>
              Attach receipt
            </Button>
          )}
          <Button variant="ghost" onClick={onEscalate}>
            Escalate to finance
          </Button>
          <Button variant="ghost" href={`/invoices/view?id=${r.invoice.id}`}>
            Open invoice
          </Button>
        </div>
      </>
    );
  } else if (kind === 'quotation' && r.quotation) {
    body = (
      <>
        <DefinitionList
          columns={1}
          items={[
            { label: 'Status', value: <StatusBadge status={r.quotation.status} /> },
            { label: 'Total inc VAT', value: formatMoney(r.quotation.totalIncVat) },
            { label: 'Valid until', value: formatDateTime(r.quotation.validUntil) },
          ]}
        />
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => onInsert(`Quotation ${r.quotation.number} is attached as a PDF.`)}>Attach quotation PDF</Button>
          <Button variant="secondary" href={`/quotations/view?id=${r.quotation.id}`}>
            Open quotation
          </Button>
        </div>
      </>
    );
  } else if (kind === 'returns') {
    body = (
      <>
        <p className="rounded-md border border-info/40 bg-info-soft p-3 text-body text-fg">Resolving this ticket never issues a refund or credit note. Those follow their own approval steps.</p>
        <ul className="flex flex-col gap-2">
          {r.return && <RecordLink href={`/returns/view?id=${r.return.id}`} label={`Return ${r.return.number}`} status={r.return.status} />}
          {r.refund && <RecordLink href={`/refunds/view?id=${r.refund.id}`} label={`Refund ${r.refund.number} · ${formatMoney(r.refund.amount)}`} status={r.refund.status} />}
          {r.creditNote && <RecordLink href={`/credit-notes/view?id=${r.creditNote.id}`} label={`Credit note ${r.creditNote.number}`} status={r.creditNote.status} />}
        </ul>
      </>
    );
  }
  return (
    <Dialog open onClose={onClose} size="drawer" title={titles[kind]}>
      <div className="flex flex-col gap-4">{body}</div>
    </Dialog>
  );
}

function RecordLink({ href, label, status }) {
  return (
    <li className="flex items-center justify-between gap-2">
      <Link href={href} className="text-body text-fg underline-offset-2 hover:underline">
        {label}
      </Link>
      <StatusBadge status={status} />
    </li>
  );
}

/** Verified specifications popup, designs 190, 201 and 202. Only catalogue values can be sent. */
function SpecDialog({ open, onClose, product, onInsert }) {
  const [chosen, setChosen] = useState([]);
  if (!product) return null;
  const specs = product.specs ?? [];
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title={`Verified specifications · ${product.sku}`}
      description={`${product.name}${product.brand ? ` · ${product.brand}` : ''}`}
      footer={
        <>
          <Button variant="secondary" href={`/products?q=${encodeURIComponent(product.sku)}`}>
            Open in catalogue
          </Button>
          <Button
            icon={FileText}
            disabled={!chosen.length}
            onClick={() => {
              onInsert(`${product.name} (${product.sku}):\n${specs.filter((x) => chosen.includes(x.id)).map((x) => `• ${x.name}: ${x.value}`).join('\n')}`);
              setChosen([]);
            }}
          >
            Add {chosen.length || ''} to reply
          </Button>
        </>
      }
    >
      {specs.length ? (
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-2 text-caption text-muted">Only specifications held in the catalogue can be sent to customers.</legend>
          {specs.map((x) => (
            <Checkbox key={x.id} label={`${x.name}: ${x.value}`} checked={chosen.includes(x.id)} onChange={(e) => setChosen((c) => (e.target.checked ? [...c, x.id] : c.filter((y) => y !== x.id)))} />
          ))}
        </fieldset>
      ) : (
        <p className="rounded-md border border-warning/40 bg-warning-soft p-3 text-body text-fg">
          The catalogue has no verified specifications or documents for this product yet. Ask the product team before answering, rather than quoting from memory.
        </p>
      )}
      <p className="mt-4 text-caption text-muted">Datasheets and installation guides will be previewed here once the catalogue stores product documents.</p>
    </Dialog>
  );
}

/** Attachment and evidence preview, design 214. */
function AttachmentsDialog({ open, onClose, attachments }) {
  return (
    <Dialog open={open} onClose={onClose} size="drawer" title="Attachments and evidence" description="Up to 10 MB each: PDF, JPG, PNG or WebP.">
      <ul className="flex flex-col gap-2">
        {attachments.map((a) => (
          <li key={a.id} className="flex items-center justify-between gap-3 rounded-md border border-border p-3">
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-body text-fg">{a.name}</span>
              <span className="text-meta text-muted">
                {a.type === 'pdf' ? 'PDF' : 'Image'} · {a.sizeKb >= 1024 ? `${(a.sizeKb / 1024).toFixed(1)} MB` : `${a.sizeKb} KB`} · from {a.by}
              </span>
            </span>
            <Badge>Preview with file storage API</Badge>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
