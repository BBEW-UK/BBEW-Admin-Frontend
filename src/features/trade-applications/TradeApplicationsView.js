'use client';

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  pointerWithin,
  rectIntersection,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { Eye, FileText, GripVertical, Lock } from 'lucide-react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { useId, useMemo, useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { TextArea } from '@/components/ui/Field';
import { KpiGrid } from '@/components/ui/KpiCards';
import { NumberCounter } from '@/components/ui/NumberCounter';
import { Select } from '@/components/ui/Select';
import { ErrorState, LoadMore, Skeleton } from '@/components/ui/States';
import { errorMessage, fieldErrors } from '@/lib/api/errors';
import { useAuth } from '@/lib/auth/AuthProvider';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { cn } from '@/lib/cn';
import { formatDate, formatInteger, formatPercent, humanize } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { spring } from '@/lib/motion';
import {
  APPLICATION_COLUMNS,
  DECISION_FROM,
  MESSAGE_REQUIRED,
  canDecide,
  tradeApplicationsService,
} from '@/lib/services/tradeApplications';

import { ApplicationDetail } from './ApplicationDetail';

/**
 * Trade application review queue as a board (GET /admin/trade-applications, oldest
 * first, one paged request per column). Drag a card to another column to record a
 * decision (long-press on touch; Space/arrows/Space on keyboard), or use the "Move to"
 * menu or the review panel. Every decision opens a confirmation.
 *
 * Rules from the API (docs/api/trade-applications.md):
 * - Approve or reject from Pending or More information required; ask for more
 *   information from Pending only. Nothing moves back to Pending: the customer
 *   resubmits.
 * - Approved and rejected applications are closed. A rejected business may apply again
 *   with a new application.
 * - The message is shown to the customer and is required to reject or ask for more
 *   information. The internal note is for staff only.
 * - Deciding needs trade_applications:APPROVE; without it the board is read-only.
 */

const DECISION_COPY = {
  APPROVED: {
    title: 'Approve trade application?',
    description:
      'The same account becomes a Trade account named after the company, and its owners are emailed. Credit is approved separately.',
    confirm: 'Approve',
    variant: 'primary',
  },
  REJECTED: {
    title: 'Reject trade application?',
    description: 'The account stays Retail and the business may apply again straight away.',
    confirm: 'Reject',
    variant: 'danger',
  },
  MORE_INFORMATION_REQUIRED: {
    title: 'Request more information?',
    description: 'The customer corrects the form or adds documents, then resubmits.',
    confirm: 'Send request',
    variant: 'primary',
  },
};

const KPI_CARDS = [
  {
    id: 'total',
    label: 'Total applications',
    tone: 'accent',
    value: (d) => d.total,
    caption: (d) => `${formatInteger(d.pending + d.moreInformation)} still open`,
  },
  { id: 'new', label: 'New applications', value: (d) => d.newLast7Days, caption: () => 'Submitted in the last 7 days' },
  { id: 'pending', label: 'Pending review', value: (d) => d.pending, caption: () => 'Waiting for a decision', captionTone: 'warning' },
  {
    id: 'more-information',
    label: 'More information',
    value: (d) => d.moreInformation,
    caption: () => 'Waiting for the customer',
  },
  {
    id: 'approved',
    label: 'Approved',
    value: (d) => d.approved,
    caption: (d) => `${formatPercent(d.approved, d.approved + d.rejected)} of decided`,
    captionTone: 'success',
  },
  { id: 'rejected', label: 'Rejected', value: (d) => d.rejected, caption: () => 'May apply again' },
];

const isOpen = (status) => status === 'PENDING' || status === 'MORE_INFORMATION_REQUIRED';
const displayName = (app) => app.tradingName ?? app.legalName;

async function loadBoard() {
  const pages = await Promise.all(APPLICATION_COLUMNS.map((status) => tradeApplicationsService.list({ status })));
  return Object.fromEntries(APPLICATION_COLUMNS.map((status, i) => [status, pages[i]]));
}

function byOldest(a, b) {
  return a.submittedAt.localeCompare(b.submittedAt);
}

// Pointer within a column first; fall back to overlap for keyboard and edge cases.
function collisionDetection(args) {
  const within = pointerWithin(args);
  return within.length ? within : rectIntersection(args);
}

export function TradeApplicationsView() {
  const dndId = useId();
  const { toast } = useToast();
  const { can } = useAuth();
  const canApprove = can(PERMISSIONS.TRADE_APPLICATIONS_APPROVE);
  const board = useResource(loadBoard, []);
  const [activeId, setActiveId] = useState(null);
  const [pending, setPending] = useState(null); // { app, to }
  const [message, setMessage] = useState('');
  const [internalNote, setInternalNote] = useState('');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [reviewId, setReviewId] = useState(null);
  const [loadingMore, setLoadingMore] = useState(null); // status
  const [loadMoreError, setLoadMoreError] = useState(null); // { status, error }

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  );

  const allApps = useMemo(
    () => (board.data ? APPLICATION_COLUMNS.flatMap((s) => board.data[s].items) : []),
    [board.data],
  );
  const activeApp = allApps.find((a) => a.id === activeId) ?? null;

  // Recount after each decision on the board.
  const stamp = allApps.map((a) => a.status).join();
  const kpis = useResource(() => tradeApplicationsService.summary(), [stamp]);

  /** Moves a card between columns locally (optimistic update and rollback). */
  function place(app, from, to) {
    board.setData((data) => {
      const next = { ...data };
      next[from] = { ...data[from], items: data[from].items.filter((a) => a.id !== app.id) };
      next[to] = { ...data[to], items: [...data[to].items.filter((a) => a.id !== app.id), app].sort(byOldest) };
      return next;
    });
  }

  function requestMove(app, to) {
    if (!to || !canApprove || !canDecide(app.status, to)) return;
    setMessage('');
    setInternalNote('');
    setErrors({});
    setPending({ app, to });
  }

  async function confirmDecision() {
    const { app, to } = pending;
    if (MESSAGE_REQUIRED.has(to) && !message.trim()) {
      setErrors({ message: 'Required.' });
      return;
    }
    setSaving(true);
    const from = app.status;
    place({ ...app, status: to }, from, to);
    try {
      const decided = await tradeApplicationsService.decide(app.id, {
        decision: to,
        message: message.trim(),
        internalNote: internalNote.trim(),
      });
      place(decided, to, to);
      toast({ title: `${displayName(app)}: ${humanize(to).toLowerCase()}`, tone: 'success' });
      setPending(null);
    } catch (error) {
      place(app, to, from);
      const fields = fieldErrors(error);
      setErrors({ message: fields.message, internalNote: fields.internalNote, form: errorMessage(error) });
    } finally {
      setSaving(false);
    }
  }

  async function loadMore(status) {
    const cursor = board.data?.[status]?.nextCursor;
    if (!cursor) return;
    setLoadingMore(status);
    setLoadMoreError(null);
    try {
      const page = await tradeApplicationsService.list({ status, cursor });
      board.setData((data) => {
        const seen = new Set(data[status].items.map((a) => a.id));
        return {
          ...data,
          [status]: { items: [...data[status].items, ...page.items.filter((a) => !seen.has(a.id))], nextCursor: page.nextCursor },
        };
      });
    } catch (error) {
      setLoadMoreError({ status, error });
    } finally {
      setLoadingMore(null);
    }
  }

  /** From the review panel: record a decision on the application being reviewed. */
  function decideFromReview(app, to) {
    setReviewId(null);
    requestMove(app, to);
  }

  const announcements = {
    onDragStart: ({ active }) => `Picked up ${nameOf(active.id)}.`,
    onDragOver: ({ active, over }) =>
      over ? `${nameOf(active.id)} is over ${humanize(over.id)}.` : `${nameOf(active.id)} is not over a column.`,
    onDragEnd: ({ active, over }) =>
      over ? `${nameOf(active.id)} dropped on ${humanize(over.id)}.` : `${nameOf(active.id)} dropped.`,
    onDragCancel: ({ active }) => `Moving ${nameOf(active.id)} was cancelled.`,
  };
  function nameOf(id) {
    const app = allApps.find((a) => a.id === id);
    return app ? displayName(app) : 'application';
  }

  const copy = pending ? DECISION_COPY[pending.to] : null;

  return (
    <>
      <PageHeader
        title="Trade applications"
        description={
          canApprove
            ? 'Oldest first. Drag a card to record a decision; on touch, press and hold to pick it up.'
            : 'Oldest first. You can review applications; deciding needs the Trade approval permission.'
        }
      />

      <KpiGrid
        label="Application summary"
        columns={6}
        cards={KPI_CARDS}
        data={kpis.data}
        error={kpis.error}
        onRetry={kpis.reload}
      />

      {board.error ? (
        <ErrorState error={board.error} onRetry={board.reload} />
      ) : !board.data ? (
        <div className="flex gap-3 overflow-hidden">
          {APPLICATION_COLUMNS.map((s) => (
            <Skeleton key={s} className="h-80 w-[82vw] max-w-xs shrink-0 md:w-auto md:flex-1" />
          ))}
        </div>
      ) : (
        <DndContext
          id={dndId}
          sensors={sensors}
          collisionDetection={collisionDetection}
          accessibility={{ announcements }}
          onDragStart={({ active }) => setActiveId(active.id)}
          onDragCancel={() => setActiveId(null)}
          onDragEnd={({ active, over }) => {
            setActiveId(null);
            const app = allApps.find((a) => a.id === active.id);
            if (app && over) requestMove(app, over.id);
          }}
        >
          <LayoutGroup>
            <div className="relative -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6 lg:mx-0 lg:grid lg:snap-none lg:grid-cols-2 lg:overflow-visible lg:px-0 xl:grid-cols-4">
              {APPLICATION_COLUMNS.map((status) => (
                <Column
                  key={status}
                  status={status}
                  page={board.data[status]}
                  activeId={activeId}
                  canApprove={canApprove}
                  onMove={requestMove}
                  onReview={(app) => setReviewId(app.id)}
                  onLoadMore={() => loadMore(status)}
                  loadingMore={loadingMore === status}
                  loadMoreError={loadMoreError?.status === status ? loadMoreError.error : null}
                />
              ))}
            </div>
          </LayoutGroup>

          <DragOverlay dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }}>
            {activeApp && (
              <motion.div initial={{ rotate: 0, scale: 1 }} animate={{ rotate: 2, scale: 1.03 }} transition={spring.snappy}>
                <AppCard app={activeApp} overlay canApprove={canApprove} />
              </motion.div>
            )}
          </DragOverlay>
        </DndContext>
      )}

      <Dialog
        open={Boolean(pending)}
        onClose={() => !saving && setPending(null)}
        title={copy?.title}
        description={
          pending
            ? [pending.app.legalName, pending.app.companyNumber && `Co. ${pending.app.companyNumber}`].filter(Boolean).join(' · ')
            : undefined
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setPending(null)} disabled={saving}>
              Cancel
            </Button>
            <Button variant={copy?.variant} onClick={confirmDecision} loading={saving}>
              {copy?.confirm}
            </Button>
          </>
        }
      >
        {copy && (
          <div className="flex flex-col gap-4 pb-2">
            <p className="text-caption text-muted">{copy.description}</p>
            {errors.form && (
              <p role="alert" className="rounded-md border border-danger/40 bg-danger-soft px-3 py-2.5 text-body text-fg">
                {errors.form}
              </p>
            )}
            <TextArea
              label={MESSAGE_REQUIRED.has(pending.to) ? 'Message to the customer' : 'Message to the customer (optional)'}
              hint="The customer sees this in their account and in the email."
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
                setErrors((x) => ({ ...x, message: null }));
              }}
              error={errors.message}
              data-autofocus
            />
            <TextArea
              label="Internal note (optional)"
              hint="Only staff see this."
              value={internalNote}
              onChange={(e) => setInternalNote(e.target.value)}
              error={errors.internalNote}
            />
          </div>
        )}
      </Dialog>

      <ApplicationDetail
        applicationId={reviewId}
        canApprove={canApprove}
        onClose={() => setReviewId(null)}
        onDecide={decideFromReview}
      />
    </>
  );
}

function Column({ status, page, activeId, canApprove, onMove, onReview, onLoadMore, loadingMore, loadMoreError }) {
  const apps = page.items;
  const { setNodeRef, isOver, active } = useDroppable({ id: status });
  const canDrop = active && canDecide(active.data.current?.status, status);

  return (
    <section
      ref={setNodeRef}
      aria-label={humanize(status)}
      className={cn(
        'flex w-[82vw] max-w-xs shrink-0 snap-start flex-col rounded-lg border bg-surface-2 transition-colors lg:w-auto lg:max-w-none',
        isOver && canDrop ? 'border-primary bg-primary-soft' : 'border-border',
      )}
    >
      <header className="flex items-center justify-between px-3 pt-3 pb-2">
        <h2 className="font-sans text-body font-medium text-fg">{humanize(status)}</h2>
        <NumberCounter
          value={apps.length}
          className="grid h-6 min-w-6 place-items-center rounded-full bg-surface px-1.5 text-meta font-medium text-muted"
        />
      </header>
      <ul className="flex min-h-32 flex-1 flex-col gap-2 p-2 pt-0">
        <AnimatePresence initial={false}>
          {apps.map((app) => (
            <motion.li key={app.id} layoutId={app.id} layout transition={spring.layout}>
              <DraggableCard app={app} hidden={activeId === app.id} canApprove={canApprove} onMove={onMove} onReview={onReview} />
            </motion.li>
          ))}
        </AnimatePresence>
        {apps.length === 0 && (
          <li className="grid flex-1 place-items-center rounded-md border border-dashed border-border-strong px-3 py-8 text-center text-meta text-subtle">
            {canApprove && DECISION_FROM[status] ? 'Drop here' : 'None'}
          </li>
        )}
      </ul>
      <LoadMore
        hasMore={Boolean(page.nextCursor)}
        loading={loadingMore}
        error={loadMoreError}
        onLoadMore={onLoadMore}
        className="mt-0 px-2 pb-3"
      />
    </section>
  );
}

function DraggableCard({ app, hidden, canApprove, onMove, onReview }) {
  const locked = !canApprove || !isOpen(app.status);
  const { attributes, listeners, setNodeRef } = useDraggable({
    id: app.id,
    data: { status: app.status },
    disabled: locked,
  });

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      aria-roledescription={locked ? undefined : 'draggable application'}
      className={cn('rounded-md outline-offset-2', hidden && 'opacity-30', !locked && 'cursor-grab touch-manipulation active:cursor-grabbing')}
    >
      <AppCard app={app} canApprove={canApprove} onMove={onMove} onReview={onReview} />
    </div>
  );
}

/** Stops a pointer/key event on an inner control from starting a drag. */
const stopDrag = {
  onPointerDown: (e) => e.stopPropagation(),
  onTouchStart: (e) => e.stopPropagation(),
  onMouseDown: (e) => e.stopPropagation(),
  onKeyDown: (e) => e.stopPropagation(),
};

function AppCard({ app, overlay = false, canApprove, onMove, onReview }) {
  const open = isOpen(app.status);
  const moves = Object.keys(DECISION_FROM).filter((to) => canDecide(app.status, to));
  return (
    <article
      className={cn(
        'flex flex-col gap-2 rounded-md border bg-surface p-3 select-none',
        overlay ? 'border-primary' : 'border-border',
      )}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-body font-medium text-fg">{displayName(app)}</p>
          <p className="truncate text-meta text-muted">{app.tradingName ? app.legalName : app.businessDescription ?? '—'}</p>
        </div>
        {!open || !canApprove ? (
          <Lock aria-label={open ? 'Read only' : 'Decision recorded'} className="mt-0.5 size-4 shrink-0 text-subtle" />
        ) : (
          <GripVertical aria-hidden className="mt-0.5 size-4 shrink-0 text-subtle" />
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1.5 text-meta text-muted">
        {app.companyNumber && <span>Co. {app.companyNumber}</span>}
        {app.companyNumber && app.vatNumber && <span aria-hidden>·</span>}
        {app.vatNumber && <span>VAT {app.vatNumber}</span>}
        <span className="inline-flex items-center gap-1">
          <FileText aria-hidden className="size-3.5" />
          {app.documentCount} {app.documentCount === 1 ? 'doc' : 'docs'}
        </span>
      </div>
      <p className="text-meta text-subtle">
        {app.decidedAt ? `Decided ${formatDate(app.decidedAt)}` : `Submitted ${formatDate(app.submittedAt)}`}
      </p>
      {!overlay && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1" {...stopDrag}>
          <Button size="sm" variant="ghost" icon={Eye} onClick={() => onReview?.(app)} className="-ml-2">
            Review
          </Button>
          {canApprove && moves.length > 0 && onMove && (
            <Select
              aria-label={`Decide on ${displayName(app)}`}
              title="Move to"
              size="sm"
              className="w-40"
              value=""
              onChange={(e) => onMove(app, e.target.value)}
              options={[{ value: '', label: 'Move to…', disabled: true }, ...moves.map((s) => ({ value: s, label: humanize(s) }))]}
            />
          )}
        </div>
      )}
    </article>
  );
}
