'use client';

import { Calculator, CalendarClock, Check, Copy, Eye, GitBranch, Pencil, Send, ShoppingCart, User, X, XCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useLayoutEffect, useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { ActionDialog, useDialogs } from '@/components/screens/ActionDialog';
import { RecordColumns, RecordHeader, RecordLoader } from '@/components/screens/RecordScreen';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { DataTable } from '@/components/ui/DataTable';
import { Dialog } from '@/components/ui/Dialog';
import { TextArea, TextField } from '@/components/ui/Field';
import { DefinitionList, MetaLine, Panel, Stepper, Timeline, TotalsList } from '@/components/ui/Panel';
import { Skeleton } from '@/components/ui/States';
import { Tabs } from '@/components/ui/Tabs';
import { errorMessage } from '@/lib/api/errors';
import { formatDate, formatDateTime, formatInteger, formatMoney } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { QUOTATION_CANCEL_REASONS, quotationActions, quotationsService } from '@/lib/services/quotations';

import { QuotationLines } from './QuotationLines';
import { QuotationPreviewDialog } from './QuotationPreview';
import { QUOTATION_LABELS, QuotationStatus } from './QuotationsView';

const STEPS = ['Requested', 'Sent', 'Accepted', 'Ordered'];
const STEP_OF = { REQUESTED: 0, SENT: 1, REVISION_REQUESTED: 1, ACCEPTED: 2, CONVERTED: 4 };
const TABS = [
  { value: 'overview', label: 'Overview' },
  { value: 'products', label: 'Products and pricing' },
  { value: 'versions', label: 'Versions' },
  { value: 'messages', label: 'Messages' },
  { value: 'activity', label: 'Activity' },
];
const toDateInput = (iso) => (iso ? iso.slice(0, 10) : '');

/** Quote details (design 100) with approval (157), PDF and send (158), versions (159) and ordering (160). */
export function QuotationDetail() {
  return (
    <RecordLoader get={quotationsService.get} backHref="/quotations" backLabel="Back to quotations" noun="Quote">
      {(q, resource) => <QuotationRecord quotation={q} onChange={resource.setData} reload={resource.reload} />}
    </RecordLoader>
  );
}

function QuotationRecord({ quotation: q, onChange, reload }) {
  const router = useRouter();
  const { toast } = useToast();
  const dialogs = useDialogs();
  const [tab, setTab] = useState('overview');
  const actions = quotationActions(q);
  const units = q.lines.reduce((n, l) => n + l.quantity, 0);
  const priced = q.version > 0;
  const closed = ['DECLINED', 'CANCELLED', 'EXPIRED'].includes(q.effectiveStatus);
  const showDiscount = q.lines.some((l) => l.discountPercent !== null && l.discountPercent !== undefined);
  const done = (next) => (next && next.id ? onChange(next) : reload());

  return (
    <>
      <RecordHeader
        backHref="/quotations"
        backLabel="Back to quotations"
        eyebrow={`Trade account quote${q.projectName ? ` · ${q.projectName}` : ''}`}
        title={priced ? `${q.number} (version ${q.version})` : q.number}
        badges={
          <>
            <QuotationStatus quotation={q} />
            {q.pendingApproval && <Badge tone="warning">Discount {q.maxDiscountPercent}% needs sign-off</Badge>}
          </>
        }
        meta={
          <MetaLine
            items={[
              q.customer.company ?? q.customer.name,
              `Requested ${formatDate(q.createdAt)}`,
              q.validUntil && `Valid until ${formatDate(q.validUntil)}`,
              q.owner && `Prepared by ${q.owner}`,
            ]}
          />
        }
        actions={
          <>
            {priced && (
              <Button variant="secondary" icon={Eye} onClick={() => dialogs.open(q.effectiveStatus === 'SENT' ? 'send' : 'preview')}>
                {q.effectiveStatus === 'SENT' ? 'Preview and resend' : 'Preview PDF'}
              </Button>
            )}
            {q.status === 'REQUESTED' && !q.pendingApproval && (
              <Button icon={Pencil} href={`/quotations/edit?id=${q.id}`}>
                {q.draft ? 'Continue draft' : 'Prepare prices'}
              </Button>
            )}
            {actions.canIssue && priced && (
              <Button variant="secondary" icon={GitBranch} onClick={() => dialogs.open('revise')}>
                New version (v{q.version + 1})
              </Button>
            )}
            {q.status === 'SENT' && (
              <Button variant="ghost" icon={CalendarClock} onClick={() => dialogs.open('extend')}>
                Extend validity
              </Button>
            )}
            {q.pendingApproval && (
              <>
                <Button variant="secondary" icon={X} onClick={() => dialogs.open('reject')}>
                  Reject discount
                </Button>
                <Button icon={Check} onClick={() => dialogs.open('approve')}>
                  Approve and send
                </Button>
              </>
            )}
            {actions.canConvert && (
              <Button icon={ShoppingCart} onClick={() => dialogs.open('convert')}>
                Convert to order
              </Button>
            )}
            {actions.canCancel && (
              <Button variant="ghost" icon={XCircle} className="text-danger" onClick={() => dialogs.open('cancel')}>
                Cancel quote
              </Button>
            )}
          </>
        }
      />

      {!closed && <Stepper steps={STEPS} current={STEP_OF[q.status] ?? 0} label="Quote progress" className="mb-5" />}

      {closed && (
        <Panel title={`Quote ${QUOTATION_LABELS[q.effectiveStatus].toLowerCase()}`} className="mb-5">
          <p className="text-caption text-muted">
            {q.effectiveStatus === 'EXPIRED'
              ? `Version ${q.version} passed its date on ${formatDate(q.validUntil)}. Send a new version or extend the validity to reopen it.`
              : q.effectiveStatus === 'DECLINED'
                ? 'The customer declined this quote.'
                : `Cancelled${q.cancelReason ? `: ${q.cancelReason}` : '.'}`}
          </p>
        </Panel>
      )}
      {q.convertedOrderId && (
        <Panel title="Ordered" className="mb-5">
          <p className="text-caption text-muted">
            {q.number} was ordered{q.convertedOrderNumber ? ` as #${q.convertedOrderNumber}` : ''}. A quote can be ordered once only.
          </p>
          <Button variant="secondary" size="sm" className="mt-3" href={`/orders/view?id=${q.convertedOrderId}`}>
            View order{q.convertedOrderNumber ? ` #${q.convertedOrderNumber}` : ''}
          </Button>
        </Panel>
      )}
      {q.status === 'REVISION_REQUESTED' && (
        <p className="mb-5 rounded-md bg-warning-soft p-3 text-body text-fg">
          <span className="font-medium">The customer asked for a revision{q.revisionNote ? ': ' : '.'}</span>
          {q.revisionNote}
        </p>
      )}

      <RecordColumns
        main={
          <>
            <Tabs tabs={TABS} value={tab} onChange={setTab} variant="underline" ariaLabel="Quote sections" idBase="quotation" />
            {tab === 'overview' && (
              <Panel title="Quote snapshot">
                <p className="mb-4 text-caption text-muted">
                  {q.lines.length} product lines · {formatInteger(units)} units.
                </p>
                {q.requestMessage && (
                  <p className="mb-4 rounded-md border border-border bg-surface-2 p-3 text-body text-fg">
                    <span className="text-muted">Customer request: </span>
                    {q.requestMessage}
                  </p>
                )}
                <DefinitionList
                  items={[
                    { label: 'Trade account', value: q.customer.company ?? q.customer.name },
                    q.customer.email && { label: 'Contact', value: `${q.customer.name} · ${q.customer.email}` },
                    q.projectName && { label: 'Project', value: q.projectName },
                    { label: 'Delivery', value: !priced ? 'Set when priced' : Number(q.deliveryExVat) ? `${formatMoney(q.deliveryExVat)} ex VAT` : 'Free delivery or collection' },
                    { label: 'VAT', value: priced ? `UK VAT ${formatMoney(q.vatAmount)}` : 'Worked out when priced' },
                    q.customerNoteOnVersion && { label: 'Note to the customer', value: q.customerNoteOnVersion },
                  ].filter(Boolean)}
                />
              </Panel>
            )}
            {tab === 'products' && (
              <DataTable
                columns={[
                  { key: 'product', header: 'Product', primary: true, cell: (l) => l.name },
                  { key: 'sku', header: 'SKU', mobile: 'subtitle', cell: (l) => <span className="font-mono text-meta">{l.sku}</span> },
                  { key: 'qty', header: 'Qty (requested)', align: 'right', cell: (l) => `${formatInteger(l.quantity)}${l.requestedQuantity !== l.quantity ? ` (${formatInteger(l.requestedQuantity)})` : ''}` },
                  { key: 'list', header: 'List ex VAT', align: 'right', cell: (l) => formatMoney(l.regularUnitExVat) },
                  { key: 'unit', header: 'Quoted ex VAT', align: 'right', cell: (l) => (l.unitPriceExVat ? formatMoney(l.unitPriceExVat) : 'Not priced') },
                  ...(showDiscount ? [{ key: 'disc', header: 'Disc', align: 'right', cell: (l) => (l.discountPercent ? `${l.discountPercent}%` : '—') }] : []),
                  { key: 'total', header: 'Line ex VAT', align: 'right', mobile: 'end', cell: (l) => formatMoney(l.lineTotalExVat) },
                ]}
                rows={q.lines}
                rowKey={(l) => String(l.lineNumber ?? l.productId)}
                caption="Quote lines"
                minWidth="44rem"
              />
            )}
            {tab === 'versions' &&
              (q.versions.length ? (
                <DataTable
                  columns={[
                    { key: 'v', header: 'Version', primary: true, cell: (v) => `v${v.version}${v.version === q.version ? ' (current)' : ''}` },
                    { key: 'at', header: 'Sent', mobile: 'subtitle', cell: (v) => `${formatDateTime(v.at)} · ${v.by}` },
                    { key: 'valid', header: 'Valid until', cell: (v) => formatDate(v.validUntil) },
                    { key: 'note', header: 'Notes', cell: (v) => [v.note, v.internalNote && `Internal: ${v.internalNote}`].filter(Boolean).join(' · ') || '—' },
                    { key: 'total', header: 'Total inc VAT', align: 'right', mobile: 'end', cell: (v) => formatMoney(v.totalIncVat) },
                  ]}
                  rows={[...q.versions].reverse()}
                  rowKey={(v) => String(v.version)}
                  caption="Versions"
                  minWidth="40rem"
                />
              ) : (
                <Panel title="Versions">
                  <p className="text-caption text-muted">No version sent yet. Each version you send is kept here and cannot be changed.</p>
                </Panel>
              ))}
            {tab === 'messages' && <MessagesPanel quotation={q} canMessage={actions.canMessage} onSent={done} />}
            {tab === 'activity' && (
              <Panel title="Activity">
                <Timeline label="Quote activity" items={[...q.activity].reverse().map((a) => ({ label: a.label, detail: a.note, meta: `${formatDateTime(a.at)} · ${a.by}` }))} />
              </Panel>
            )}
          </>
        }
        side={
          <>
            <Panel
              title="Totals"
              actions={
                priced && (
                  <Button variant="ghost" size="sm" icon={Calculator} onClick={() => dialogs.open('calc')}>
                    Calculator
                  </Button>
                )
              }
            >
              {priced ? (
                <TotalsList
                  rows={[
                    { label: 'Subtotal ex VAT', value: formatMoney(q.subtotalExVat) },
                    ...(Number(q.discountExVat) ? [{ label: 'Discounts', value: `−${formatMoney(q.discountExVat)}`, tone: 'success' }] : []),
                    { label: 'Delivery ex VAT', value: formatMoney(q.deliveryExVat) },
                    { label: 'UK VAT', value: formatMoney(q.vatAmount) },
                    { label: 'Total inc VAT', value: formatMoney(q.totalIncVat), emphasis: true },
                  ]}
                />
              ) : (
                <p className="text-caption text-muted">Not priced yet. Totals are worked out when the first version is sent.</p>
              )}
            </Panel>
            <Panel title="Trade account">
              <DefinitionList columns={1} items={[{ label: 'Account', value: q.customer.company ?? q.customer.name }, q.customer.email && { label: 'Email', value: q.customer.email }].filter(Boolean)} />
              <Button variant="secondary" size="sm" icon={User} className="mt-3" href={`/customers?open=${q.customer.id}`}>
                Open customer
              </Button>
            </Panel>
          </>
        }
      />

      {priced && (
        <QuotationPreviewDialog
          open={dialogs.is('preview') || dialogs.is('send')}
          onClose={dialogs.close}
          quotation={q}
          onSend={
            dialogs.is('send')
              ? async (input) => {
                  done(await quotationsService.send(q.id, input));
                  toast({ title: 'Quote sent', description: input.to, tone: 'success' });
                }
              : undefined
          }
        />
      )}
      <ApproveDialog open={dialogs.is('approve')} onClose={dialogs.close} quotation={q} onDone={done} />
      <ActionDialog
        open={dialogs.is('reject')}
        onClose={dialogs.close}
        title={`Reject the discount on ${q.number}`}
        description="The version is not sent. It goes back to the person who prepared it as a draft."
        confirmLabel="Reject discount"
        tone="danger"
        reasons={['Price below margin floor', 'Customer not eligible', 'Other']}
        reasonLabel="Reason category"
        noteLabel="Internal audit note"
        noteRequired
        onConfirm={async ({ reason, note }) => done(await quotationsService.rejectApproval(q.id, reason, note))}
        successMessage="Discount rejected"
      />
      <ActionDialog
        open={dialogs.is('cancel')}
        onClose={dialogs.close}
        title={`Cancel ${q.number}`}
        description="The quote is closed and the customer is emailed. It cannot be reopened."
        confirmLabel="Cancel quote"
        tone="danger"
        reasons={QUOTATION_CANCEL_REASONS}
        reasonLabel="Reason"
        noteLabel="Note (optional)"
        onConfirm={async ({ reason, note }) => done(await quotationsService.cancel(q.id, [reason, note].filter(Boolean).join(' · ').slice(0, 500)))}
        successMessage="Quote cancelled"
      />
      <ExtendDialog key={`extend-${q.version}`} open={dialogs.is('extend')} onClose={dialogs.close} quotation={q} onDone={done} />
      <ReviseDialog key={`revise-${q.version}`} open={dialogs.is('revise')} onClose={dialogs.close} quotation={q} onDone={done} />
      <ActionDialog
        open={dialogs.is('convert')}
        onClose={dialogs.close}
        title={`Convert ${q.number} (v${q.version}) to an order`}
        description={`Creates one order for ${q.customer.company ?? q.customer.name} at the quoted prices (${formatMoney(q.totalIncVat)} inc VAT). A quote is ordered once only.`}
        confirmLabel="Create order"
        onConfirm={async () => {
          const order = await quotationsService.convert(q.id);
          router.push(`/orders/view?id=${order.id}`);
        }}
        successMessage="Order created from quote"
      />
      {priced && <CalculatorDialog open={dialogs.is('calc')} onClose={dialogs.close} subtotal={q.subtotalExVat} />}
    </>
  );
}

/** Messages with the customer (quotes:EDIT to send). The customer sees them in their account. */
function MessagesPanel({ quotation: q, canMessage, onSent }) {
  const { toast } = useToast();
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Panel title="Messages" description="Shared with the customer">
      {q.messages.length ? (
        <ul className="mb-4 flex flex-col gap-3">
          {q.messages.map((m) => (
            <li key={m.id} className={`rounded-md p-3 text-body ${m.from === 'STAFF' ? 'bg-surface-2' : 'border border-border'}`}>
              <p className="whitespace-pre-line text-fg">{m.body}</p>
              <p className="mt-1 text-meta text-muted">
                {m.author} · {formatDateTime(m.at)}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mb-4 text-caption text-muted">No messages yet.</p>
      )}
      {canMessage && (
        <form
          className="flex flex-col gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!body.trim()) return;
            setBusy(true);
            try {
              onSent(await quotationsService.message(q.id, body.trim()));
              setBody('');
              toast({ title: 'Message sent', tone: 'success' });
            } catch (error) {
              toast({ title: 'Message not sent', description: errorMessage(error), tone: 'danger' });
            } finally {
              setBusy(false);
            }
          }}
        >
          <TextArea label="Message to the customer" rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Lead time on the larger items is two to three working days…" />
          <Button type="submit" variant="secondary" size="sm" icon={Send} loading={busy} disabled={!body.trim()} className="self-end">
            Send message
          </Button>
        </form>
      )}
    </Panel>
  );
}

function ApproveDialog({ open, onClose, quotation: q, onDone }) {
  const [validUntil, setValidUntil] = useState(toDateInput(q.pendingValidUntil ?? q.validUntil));
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title={`Approve ${q.number}`}
      description={`Approves the discount (largest ${q.maxDiscountPercent}%) and sends the version to the customer.`}
      confirmLabel="Approve and send"
      noteLabel="Approval note (optional)"
      onConfirm={async ({ note }) => onDone(await quotationsService.approve(q.id, { validUntil: validUntil ? new Date(validUntil).toISOString() : null, note }))}
      successMessage="Discount approved and quote sent"
    >
      <TextField label="Valid until" type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} hint="Blank: 30 days from sending" />
    </ActionDialog>
  );
}

/** Same prices, new date. The API records this as a new version, which the customer is sent. */
function ExtendDialog({ open, onClose, quotation: q, onDone }) {
  const [validUntil, setValidUntil] = useState(toDateInput(q.validUntil));
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title="Extend validity"
      description={`Sends version ${q.version + 1} with the same prices and the new date. Version ${q.version} stays in the history.`}
      confirmLabel="Extend validity"
      onConfirm={async () => {
        if (!validUntil) throw new Error('Choose the new date.');
        onDone(await quotationsService.extend(q.id, new Date(validUntil).toISOString()));
      }}
      successMessage="Validity extended"
    >
      <TextField label="New expiry date" type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
    </ActionDialog>
  );
}

/** New version (design 159): new prices and a reason; the earlier version is kept. */
function ReviseDialog({ open, onClose, quotation: q, onDone }) {
  const [lines, setLines] = useState(() =>
    q.lines.map(({ productId, sku, name, quantity, requestedQuantity, unitPriceExVat, discountPercent }) => ({ productId, sku, name, quantity, requestedQuantity, unitPriceExVat: unitPriceExVat ?? '', discountPercent: discountPercent ?? 0 })),
  );
  const [validUntil, setValidUntil] = useState('');
  const linesKey = JSON.stringify(lines);
  const priced = useResource(
    () => (open ? quotationsService.price({ customerType: q.customer.type, accountId: q.customer.id, lines: JSON.parse(linesKey), deliveryExVat: q.deliveryExVat ?? '0.00' }) : Promise.resolve(null)),
    [open, linesKey],
  );

  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      size="drawer-lg"
      title={`New version v${q.version + 1}`}
      description={`v${q.version} stays in the history and the customer is emailed the new prices. ${priced.data?.totalIncVat ? `New total ${formatMoney(priced.data.totalIncVat)} inc VAT (was ${formatMoney(q.totalIncVat)}).` : ''}`}
      confirmLabel={`Send version ${q.version + 1}`}
      noteLabel="Reason for the change (internal)"
      noteRequired
      notePlaceholder="e.g. Customer asked for a cable price adjustment"
      onConfirm={async ({ note }) => {
        if (lines.some((l) => !/^\d+(\.\d{1,4})?$/.test(String(l.unitPriceExVat)))) throw new Error('Enter a unit price for every line.');
        onDone(await quotationsService.revise(q.id, { lines, reason: note, validUntil: validUntil ? new Date(validUntil).toISOString() : null }));
      }}
      successMessage="New version sent"
    >
      <TextField label="Valid until" type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} hint="Blank: 30 days from sending" />
      <QuotationLines value={lines} onChange={setLines} priced={priced.data?.lines} customerType={q.customer.type} />
    </ActionDialog>
  );
}

/** Trade discount and margin calculator (design 157). The service does the arithmetic. */
function CalculatorDialog({ open, onClose, subtotal }) {
  const [base, setBase] = useState(subtotal);
  const [discount, setDiscount] = useState('10');
  const result = useResource(() => (open ? quotationsService.calculate({ subtotalExVat: base, discountPercent: discount }) : Promise.resolve(null)), [open, base, discount]);
  useLayoutEffect(() => () => setBase(subtotal), [subtotal]);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Trade discount calculator"
      description="Try a discount before changing the quote. Nothing is saved."
      footer={
        <Button variant="secondary" icon={Copy} onClick={onClose}>
          Done
        </Button>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Catalogue subtotal ex VAT (£)" inputMode="decimal" value={base ?? ''} onChange={(e) => setBase(e.target.value.replace(/[^\d.]/g, ''))} />
        <TextField label="Trade discount (%)" type="number" min={0} max={50} value={discount} onChange={(e) => setDiscount(e.target.value)} />
      </div>
      {result.error ? (
        <p className="mt-4 text-caption text-muted">{errorMessage(result.error)}</p>
      ) : result.data ? (
        <TotalsList
          className="mt-4"
          rows={[
            { label: 'Discount', value: `−${formatMoney(result.data.discountExVat)}` },
            { label: 'Net quoted', value: formatMoney(result.data.netExVat) },
            { label: 'UK VAT (20%)', value: formatMoney(result.data.vatAmount) },
            { label: 'Gross total', value: formatMoney(result.data.totalIncVat), emphasis: true },
          ]}
        />
      ) : (
        <Skeleton className="mt-4 h-32" />
      )}
    </Dialog>
  );
}
