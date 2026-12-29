'use client';

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { ArrowRight, Check, GripVertical, ListChecks, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useId, useLayoutEffect, useState } from 'react';

import { toastBulkResult } from '@/components/screens/bulk';
import { useToast } from '@/components/feedback/ToastProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { Dialog } from '@/components/ui/Dialog';
import { ExpandableCard } from '@/components/ui/ExpandableCard';
import { TextArea } from '@/components/ui/Field';
import { KpiGrid } from '@/components/ui/KpiCards';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/States';
import { errorMessage } from '@/lib/api/errors';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { duration, ease } from '@/lib/motion';
import { useAuth } from '@/lib/auth/AuthProvider';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { APPROVAL_TYPES, approvalsService } from '@/lib/services/approvals';

/**
 * Central approval queue (BBEW_BACKEND_CONTEXT.md §5.12): changes by sub-admins to prices,
 * discounts, products and refunds. Tick several to approve or reject them together. Drag the handle to set review
 * priority; the order is saved to the server. Expand an item to compare old and new
 * values, then approve or reject (rejection needs a reason).
 *
 * The server must stop people approving their own changes; the UI does not decide that.
 */

const KPI_CARDS = [
  { id: 'pending', label: 'Pending', value: (d) => d.pending, caption: () => 'In this queue', captionTone: 'warning' },
  { id: 'review', label: 'Under review', value: (d) => d.underReview, caption: () => 'Opened by a reviewer' },
  { id: 'approved', label: 'Approved', value: (d) => d.approved, caption: () => 'Applied to the live site', captionTone: 'success' },
  { id: 'rejected', label: 'Rejected', value: (d) => d.rejected, caption: () => 'Returned with a reason' },
  { id: 'revision', label: 'Revision requested', value: (d) => d.revisionRequested, caption: () => 'Back with the requester' },
  { id: 'overdue', label: 'Overdue', value: (d) => d.overdue, caption: () => 'Waiting over 48 hours', captionTone: 'danger' },
];

const TYPE_TONES = { PRICING: 'warning', PRODUCT: 'primary', DISCOUNT: 'info', REFUND: 'danger' };

export function ApprovalsView() {
  const dndId = useId();
  const { toast } = useToast();
  const canDecide = useAuth().can(PERMISSIONS.APPROVALS_APPROVE);
  const queue = useResource(() => approvalsService.list(), []);
  // Recount after each decision.
  const kpis = useResource(() => approvalsService.summary(), [queue.data?.length ?? -1]);
  const [activeId, setActiveId] = useState(null);
  /** The requests a rejection reason is being written for, or null. */
  const [rejecting, setRejecting] = useState(null);
  const [selected, setSelected] = useState(() => new Set());
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState(null);
  const [busyId, setBusyId] = useState(null); // a request id, or BULK
  useLayoutEffect(
    () => () => {
      setRejecting(null);
      setSelected(new Set());
    },
    [],
  );
  const chosen = (queue.data ?? []).filter((r) => selected.has(r.id));

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  async function onDragEnd({ active, over }) {
    setActiveId(null);
    if (!over || active.id === over.id) return;
    const before = queue.data;
    const from = before.findIndex((r) => r.id === active.id);
    const to = before.findIndex((r) => r.id === over.id);
    const next = arrayMove(before, from, to);
    queue.setData(next);
    try {
      await approvalsService.reorder(next.map((r) => r.id));
    } catch (error) {
      queue.setData(before);
      toast({ title: 'Priority not saved', description: errorMessage(error), tone: 'danger' });
    }
  }

  /** Takes decided requests out of the queue and the selection. */
  function drop(ids) {
    queue.setData((list) => list.filter((r) => !ids.includes(r.id)));
    setSelected((s) => new Set([...s].filter((id) => !ids.includes(id))));
  }

  function toggle(id) {
    setSelected((s) => {
      const next = new Set(s);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  async function decideMany(requests, decision, note) {
    setBusyId(BULK);
    try {
      const result = await approvalsService.decideMany({ ids: requests.map((r) => r.id), decision, reason: note });
      drop(result.updated);
      toastBulkResult(toast, result, { one: 'change', many: 'changes', done: decision === 'APPROVE' ? 'approved' : 'rejected' });
      return true;
    } catch (error) {
      toast({ title: 'Decisions not saved', description: errorMessage(error), tone: 'danger' });
      return false;
    } finally {
      setBusyId(null);
    }
  }

  function startReject(requests) {
    setReason('');
    setReasonError(null);
    setRejecting(requests);
  }

  async function decide(request, decision, note) {
    setBusyId(request.id);
    try {
      await approvalsService.decide({ id: request.id, decision, reason: note });
      drop([request.id]);
      toast({
        title: decision === 'APPROVE' ? 'Change approved' : 'Change rejected',
        description: request.title,
        tone: decision === 'APPROVE' ? 'success' : 'info',
      });
      return true;
    } catch (error) {
      toast({ title: 'Decision not saved', description: errorMessage(error), tone: 'danger' });
      return false;
    } finally {
      setBusyId(null);
    }
  }

  async function confirmReject() {
    if (!reason.trim()) {
      setReasonError('Required.');
      return;
    }
    const done = rejecting.length === 1 ? await decide(rejecting[0], 'REJECT', reason.trim()) : await decideMany(rejecting, 'REJECT', reason.trim());
    if (done) setRejecting(null);
  }

  const activeItem = queue.data?.find((r) => r.id === activeId);

  return (
    <>
      <PageHeader
        title="Approval queue"
        description="Changes sub-admins made to prices, discounts, products and refunds. Drag the handle to set priority; expand an item to compare."
      />

      <KpiGrid label="Approval summary" columns={6} cards={KPI_CARDS} data={kpis.data} error={kpis.error} onRetry={kpis.reload} />

      {queue.error ? (
        <ErrorState error={queue.error} onRetry={queue.reload} />
      ) : !queue.data ? (
        <ListSkeleton rows={5} />
      ) : queue.data.length === 0 ? (
        <EmptyState icon={ListChecks} title="Queue is clear" description="Nothing is waiting for approval." />
      ) : (
        <>
        {canDecide && (
          <div className="sticky top-[calc(var(--topbar-h)+0.5rem)] z-20 lg:top-[calc(var(--desktop-topbar-h)+0.5rem)] mb-2 flex min-h-14 flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-border bg-surface px-3 py-1.5 shadow-card">
            <Checkbox
              label={chosen.length ? `${chosen.length} selected` : 'Select all'}
              checked={chosen.length === queue.data.length}
              indeterminate={chosen.length > 0 && chosen.length < queue.data.length}
              onChange={() => setSelected(chosen.length === queue.data.length ? new Set() : new Set(queue.data.map((r) => r.id)))}
            />
            <div className="ml-auto flex gap-2">
              <Button size="sm" variant="secondary" icon={X} disabled={!chosen.length || busyId !== null} onClick={() => startReject(chosen)}>
                Reject
              </Button>
              <Button size="sm" icon={Check} disabled={!chosen.length || busyId !== null} loading={busyId === BULK && !rejecting} onClick={() => decideMany(chosen, 'APPROVE')}>
                Approve
              </Button>
            </div>
          </div>
        )}
        <DndContext
          id={dndId}
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={({ active }) => setActiveId(active.id)}
          onDragCancel={() => setActiveId(null)}
          onDragEnd={onDragEnd}
        >
          <SortableContext items={queue.data.map((r) => r.id)} strategy={verticalListSortingStrategy}>
            <ol className="flex flex-col gap-2">
              <AnimatePresence initial={false}>
                {queue.data.map((request, index) => (
                  <motion.li
                    key={request.id}
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0, x: 60 }}
                    transition={{ duration: duration.base, ease: ease.out }}
                  >
                    <SortableRequest
                      request={request}
                      position={index + 1}
                      busy={busyId === request.id}
                      canDecide={canDecide}
                      selected={selected.has(request.id)}
                      onToggle={() => toggle(request.id)}
                      onApprove={() => decide(request, 'APPROVE')}
                      onReject={() => startReject([request])}
                    />
                  </motion.li>
                ))}
              </AnimatePresence>
            </ol>
          </SortableContext>
          <DragOverlay>
            {activeItem && (
              <div className="flex items-center gap-3 rounded-2xl border border-primary bg-surface px-4 py-3">
                <GripVertical aria-hidden className="size-5 text-primary-ink" />
                <span className="truncate text-body font-semibold">{activeItem.title}</span>
              </div>
            )}
          </DragOverlay>
        </DndContext>
        </>
      )}

      <Dialog
        open={Boolean(rejecting)}
        onClose={() => busyId === null && setRejecting(null)}
        title={rejecting?.length > 1 ? `Reject ${rejecting.length} changes?` : 'Reject this change?'}
        description={rejecting?.length > 1 ? 'Each author gets the same reason.' : rejecting?.[0].title}
        footer={
          <>
            <Button variant="secondary" onClick={() => setRejecting(null)} disabled={busyId !== null}>
              Cancel
            </Button>
            <Button variant="danger" onClick={confirmReject} loading={busyId !== null}>
              {rejecting?.length > 1 ? 'Reject changes' : 'Reject change'}
            </Button>
          </>
        }
      >
        <TextArea
          label="Reason"
          hint="Sent to the author and kept in the audit log."
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            setReasonError(null);
          }}
          error={reasonError}
          data-autofocus
        />
      </Dialog>
    </>
  );
}

/** `busyId` while a bulk decision is being saved. */
const BULK = 'bulk';

function SortableRequest({ request, position, busy, canDecide, selected, onToggle, onApprove, onReject }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: request.id,
  });

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: transform ? `translate3d(0, ${Math.round(transform.y)}px, 0)` : undefined,
        transition,
      }}
      className={cn(isDragging && 'opacity-30')}
    >
      <ExpandableCard
        animateLayout={false}
        className={selected ? 'border-primary' : undefined}
        leading={
          <>
          <button
            ref={setActivatorNodeRef}
            type="button"
            {...attributes}
            {...listeners}
            aria-label={`Reorder ${request.title}, position ${position}`}
            className="grid w-11 shrink-0 cursor-grab touch-none place-items-center border-r border-border text-subtle hover:bg-surface-2 hover:text-fg active:cursor-grabbing"
          >
            <GripVertical aria-hidden className="size-5" />
          </button>
          {canDecide && <Checkbox className="h-auto self-stretch" aria-label={`Select ${request.title}`} checked={selected} onChange={onToggle} />}
          </>
        }
        summary={
          <div className="flex items-start gap-3">
            <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-surface-2 text-meta font-semibold text-muted tabular-nums">
              {position}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-body font-semibold text-fg">{request.title}</p>
              <p className="text-meta text-muted">
                {request.submittedBy}
                {request.submittedByRole && ` (${request.submittedByRole})`} · {formatDateTime(request.submittedAt)}
              </p>
            </div>
            <Badge tone={TYPE_TONES[request.type]}>{APPROVAL_TYPES[request.type]}</Badge>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <ul className="flex flex-col gap-2">
            {request.changes.map((change) => (
              <li key={change.field} className="rounded-md border border-border p-3">
                <p className="mb-2 text-meta font-semibold text-muted">{change.field}</p>
                <div className="flex flex-col gap-1.5 text-body sm:flex-row sm:items-center sm:gap-3">
                  <span className="rounded bg-danger-soft px-2 py-1 text-fg line-through decoration-danger/60">
                    <span className="sr-only">Before: </span>
                    {change.before}
                  </span>
                  <ArrowRight aria-hidden className="hidden size-4 shrink-0 text-subtle sm:block" />
                  <span className="rounded bg-success-soft px-2 py-1 font-semibold text-fg">
                    <span className="sr-only">After: </span>
                    {change.after}
                  </span>
                </div>
              </li>
            ))}
          </ul>
          {canDecide && (
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" icon={X} onClick={onReject} disabled={busy}>
              Reject
            </Button>
            <Button icon={Check} onClick={onApprove} loading={busy}>
              Approve
            </Button>
          </div>
          )}
        </div>
      </ExpandableCard>
    </div>
  );
}
