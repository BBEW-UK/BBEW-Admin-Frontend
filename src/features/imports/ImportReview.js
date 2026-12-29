'use client';

import { AlertTriangle, ArrowLeft, ArrowRight, Check, CircleSlash, ExternalLink, FileSpreadsheet, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useLayoutEffect, useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState, ErrorState, ListSkeleton, LoadMore, Skeleton } from '@/components/ui/States';
import { Tabs } from '@/components/ui/Tabs';
import { errorMessage } from '@/lib/api/errors';
import { useAuth } from '@/lib/auth/AuthProvider';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { BULK_LIMIT, formatBytes } from '@/lib/catalogue';
import { cn } from '@/lib/cn';
import { formatDateTime, formatInteger } from '@/lib/format';
import { usePagedResource } from '@/lib/hooks/usePagedResource';
import { useResource } from '@/lib/hooks/useResource';
import { duration, ease } from '@/lib/motion';
import { NOT_APPLICABLE } from '@/lib/productSpreadsheet';
import { importsService } from '@/lib/services/catalogue';

/** The server decides at most this many rows per "next pending rows" call. */
const BATCH = 500;
/** 50 × 500 = 25,000 rows: more than an import can hold (20,000), so the loop always ends. */
const MAX_BATCHES = 50;

const ACTION_TABS = [
  { value: 'ALL', label: 'All rows' },
  { value: 'CREATE', label: 'New' },
  { value: 'UPDATE', label: 'Updates' },
  { value: 'UNCHANGED', label: 'Unchanged' },
  { value: 'INVALID', label: 'Problems' },
];

const ACTION_LABELS = { CREATE: 'New', UPDATE: 'Update', UNCHANGED: 'Unchanged', INVALID: 'Problem' };
const STATE_LABELS = { PENDING: 'Waiting', APPROVED: 'Approved', REJECTED: 'Rejected', FAILED: 'Failed', NOT_APPLICABLE: 'Nothing to do' };

/** /imports/review?id=… (read inside Suspense: see the page). */
export function ReviewPage() {
  const id = useSearchParams().get('id');
  if (!id) {
    return (
      <>
        <BackLink />
        <EmptyState icon={FileSpreadsheet} title="No import chosen" description="Open an import from the list." />
      </>
    );
  }
  return <ImportReview key={id} importId={id} />;
}

export function ReviewSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading import">
      <Skeleton className="mb-3 h-6 w-28" />
      <Skeleton className="mb-5 h-9 w-72 max-w-full" />
      <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-20" />
        ))}
      </div>
      <ListSkeleton rows={4} />
    </div>
  );
}

function ImportReview({ importId }) {
  const { can } = useAuth();
  const { toast } = useToast();
  const canApprove = can(PERMISSIONS.CATALOGUE_IMPORTS_APPROVE);
  const canSubmit = can(PERMISSIONS.CATALOGUE_IMPORTS_SUBMIT);
  const job = useResource(() => importsService.get(importId), [importId]);

  const [action, setAction] = useState('ALL');
  const [pendingOnly, setPendingOnly] = useState(false);
  const rows = usePagedResource(
    (cursor) => importsService.rows(importId, { action: action === 'ALL' ? undefined : action, state: pendingOnly ? 'PENDING' : undefined, cursor }),
    [importId, action, pendingOnly],
  );

  const [selected, setSelected] = useState(() => new Set());
  const [lastFilter, setLastFilter] = useState(`${action}|${pendingOnly}`);
  if (`${action}|${pendingOnly}` !== lastFilter) {
    setLastFilter(`${action}|${pendingOnly}`);
    setSelected(new Set());
  }

  /** { kind: 'CREATE' | 'UPDATE' | 'REJECT_REST' | 'CANCEL' } while a confirmation is open. */
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(null);
  const [failures, setFailures] = useState([]);

  // Activity keeps this screen mounted when the user moves away: drop transient UI.
  useLayoutEffect(
    () => () => {
      setConfirm(null);
      setSelected(new Set());
    },
    [],
  );

  const data = job.data;
  const open = data?.status === 'IN_REVIEW';
  const selectable = open && canApprove;

  function refresh() {
    job.reload();
    rows.reload();
  }

  function report(totals, verb) {
    setFailures(totals.failed);
    const parts = [];
    if (totals.approved) parts.push(`${formatInteger(totals.approved)} approved`);
    if (totals.rejected) parts.push(`${formatInteger(totals.rejected)} rejected`);
    if (totals.skipped) parts.push(`${formatInteger(totals.skipped)} already decided by someone else`);
    if (totals.failed.length) parts.push(`${formatInteger(totals.failed.length)} could not be applied`);
    toast({
      title: parts.length ? `Rows ${verb}` : 'Nothing to decide',
      description: parts.join(', ') || 'No rows were waiting.',
      tone: totals.failed.length ? 'warning' : 'success',
    });
  }

  /** Decides pending rows 500 at a time until none of that kind are left. */
  async function decideAll(decision, rowAction) {
    setConfirm(null);
    setBusy(rowAction ?? decision);
    const totals = { approved: 0, rejected: 0, skipped: 0, failed: [] };
    try {
      for (let i = 0; i < MAX_BATCHES; i += 1) {
        const result = await importsService.decide(importId, { decision, action: rowAction });
        totals.approved += result.approved;
        totals.rejected += result.rejected;
        totals.skipped += result.skipped;
        totals.failed.push(...result.failed);
        const decided = result.approved + result.rejected + result.skipped + result.failed.length;
        if (decided < BATCH || result.remainingPending === 0) break;
      }
      report(totals, decision === 'APPROVE' ? 'approved' : 'rejected');
    } catch (error) {
      if (totals.approved || totals.rejected) report(totals, 'partly decided');
      toast({ title: 'Not all rows were decided', description: errorMessage(error), tone: 'danger' });
    } finally {
      setBusy(null);
      refresh();
    }
  }

  async function decideSelected(decision) {
    const rowIds = [...selected];
    setBusy(`selected-${decision}`);
    const totals = { approved: 0, rejected: 0, skipped: 0, failed: [] };
    try {
      for (let i = 0; i < rowIds.length; i += BULK_LIMIT) {
        const result = await importsService.decide(importId, { decision, rowIds: rowIds.slice(i, i + BULK_LIMIT) });
        totals.approved += result.approved;
        totals.rejected += result.rejected;
        totals.skipped += result.skipped;
        totals.failed.push(...result.failed);
      }
      setSelected(new Set());
      report(totals, decision === 'APPROVE' ? 'approved' : 'rejected');
    } catch (error) {
      toast({ title: 'Rows not decided', description: errorMessage(error), tone: 'danger' });
    } finally {
      setBusy(null);
      refresh();
    }
  }

  async function cancelImport() {
    setConfirm(null);
    setBusy('CANCEL');
    try {
      await importsService.cancel(importId);
      toast({ title: 'Import cancelled', description: 'Rows still waiting were rejected. Approved rows stay applied.', tone: 'success' });
    } catch (error) {
      toast({ title: 'Import not cancelled', description: errorMessage(error), tone: 'danger' });
    } finally {
      setBusy(null);
      refresh();
    }
  }

  if (job.error) {
    return (
      <>
        <BackLink />
        <ErrorState error={job.error} onRetry={job.reload} />
      </>
    );
  }
  if (!data) return <ReviewSkeleton />;

  const { progress } = data;
  const pendingRows = (rows.items ?? []).filter((r) => r.state === 'PENDING');
  const allSelected = pendingRows.length > 0 && pendingRows.every((r) => selected.has(r.id));
  const someSelected = pendingRows.some((r) => selected.has(r.id));

  function toggle(rowId) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(rowId)) next.delete(rowId);
      else next.add(rowId);
      return next;
    });
  }

  const skipping = data.invalidCount ? `${formatInteger(data.invalidCount)} ${data.invalidCount === 1 ? 'row' : 'rows'} with problems` : null;

  const CONFIRMS = {
    ALL_VALID: {
      title: `Upload ${formatInteger(progress.pending)} products?`,
      description: `${formatInteger(progress.pendingCreates)} new products are created and ${formatInteger(progress.pendingUpdates)} are updated with the values in the file.${skipping ? ` The ${skipping} are left out; fix them in the file and upload it again.` : ''}`,
      button: 'Upload products',
      run: () => decideAll('APPROVE'),
    },
    CREATE: {
      title: `Create ${formatInteger(progress.pendingCreates)} products?`,
      description: 'Each new row becomes a product with the values in the file. Rows that fail (for example a SKU that now exists) are listed afterwards.',
      button: 'Create products',
      run: () => decideAll('APPROVE', 'CREATE'),
    },
    UPDATE: {
      title: `Apply ${formatInteger(progress.pendingUpdates)} updates?`,
      description: 'The changes shown are written to the products. A product edited since the upload is skipped and listed as failed.',
      button: 'Apply updates',
      run: () => decideAll('APPROVE', 'UPDATE'),
    },
    REJECT_REST: {
      title: `Reject ${formatInteger(progress.pending)} waiting rows?`,
      description: 'Nothing in them is applied. When no rows are left waiting, the import is complete.',
      button: 'Reject rows',
      danger: true,
      run: () => decideAll('REJECT'),
    },
    CANCEL: {
      title: 'Cancel this import?',
      description: `The ${formatInteger(progress.pending)} rows still waiting are rejected. Rows already approved stay applied.`,
      button: 'Cancel import',
      danger: true,
      run: cancelImport,
    },
  };
  const confirming = confirm ? CONFIRMS[confirm] : null;

  return (
    <>
      <BackLink />
      <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-64">
          <h1 className="flex flex-wrap items-center gap-2 font-display text-title tracking-[-0.3px] text-fg">
            <span className="min-w-0 break-all">{data.fileName}</span>
            <StatusBadge status={data.status} />
          </h1>
          <p className="mt-1 text-caption text-muted">
            Uploaded by {data.uploadedBy.firstName} {data.uploadedBy.lastName} on {formatDateTime(data.createdAt)} · {formatInteger(data.rowCount)} rows ·{' '}
            {formatBytes(data.sizeBytes)}
            {data.completedAt && ` · Closed ${formatDateTime(data.completedAt)}`}
          </p>
        </div>
        {open && canSubmit && (
          <Button variant="secondary" size="sm" icon={CircleSlash} loading={busy === 'CANCEL'} disabled={Boolean(busy)} onClick={() => setConfirm('CANCEL')}>
            Cancel import
          </Button>
        )}
      </header>

      <dl className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="New products" value={data.createCount} hint={`${formatInteger(progress.pendingCreates)} waiting`} />
        <Stat label="Updates" value={data.updateCount} hint={`${formatInteger(progress.pendingUpdates)} waiting`} />
        <Stat label="Unchanged" value={data.unchangedCount} hint="Nothing to apply" />
        <Stat label="With problems" value={data.invalidCount} hint={data.invalidCount ? 'Left out of the upload' : 'None'} tone={data.invalidCount ? 'danger' : undefined} />
      </dl>

      <Progress progress={progress} />

      {data.ignoredColumns.length > 0 && (
        <p className="mb-4 flex gap-2 rounded-md border border-warning/40 bg-warning-soft px-3 py-2.5 text-body text-fg">
          <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
          <span>
            These columns were not recognised and were ignored: <span className="font-semibold">{data.ignoredColumns.join(', ')}</span>.
          </span>
        </p>
      )}

      {open && canApprove && progress.pending > 0 && (
        <section aria-label="Decide waiting rows" className="mb-5 rounded-lg border border-border bg-surface p-4 shadow-card">
          <h2 className="text-section text-fg">Upload the products</h2>
          <p className="mt-1 text-caption text-muted">
            Check the rows below first. Uploading writes the values to the catalogue straight away.
            {skipping && ` The ${skipping} are left out, so they do not hold up the rest.`}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" icon={Check} loading={busy === 'APPROVE'} disabled={Boolean(busy)} onClick={() => setConfirm('ALL_VALID')}>
              {skipping ? 'Upload all except problems' : 'Upload all'} ({formatInteger(progress.pending)})
            </Button>
            {progress.pendingCreates > 0 && progress.pendingUpdates > 0 && (
              <Button size="sm" variant="secondary" icon={Check} loading={busy === 'CREATE'} disabled={Boolean(busy)} onClick={() => setConfirm('CREATE')}>
                Only new ({formatInteger(progress.pendingCreates)})
              </Button>
            )}
            {progress.pendingCreates > 0 && progress.pendingUpdates > 0 && (
              <Button size="sm" variant="secondary" icon={Check} loading={busy === 'UPDATE'} disabled={Boolean(busy)} onClick={() => setConfirm('UPDATE')}>
                Only updates ({formatInteger(progress.pendingUpdates)})
              </Button>
            )}
            <Button size="sm" variant="secondary" icon={X} loading={busy === 'REJECT'} disabled={Boolean(busy)} onClick={() => setConfirm('REJECT_REST')}>
              Reject the rest ({formatInteger(progress.pending)})
            </Button>
          </div>
        </section>
      )}

      {failures.length > 0 && (
        <section aria-label="Rows that could not be applied" className="mb-5 rounded-lg border border-danger/40 bg-danger-soft p-4">
          <div className="flex items-start justify-between gap-2">
            <h2 className="text-section text-fg">
              {formatInteger(failures.length)} {failures.length === 1 ? 'row' : 'rows'} could not be applied
            </h2>
            <button
              type="button"
              aria-label="Dismiss"
              onClick={() => setFailures([])}
              className="-m-2.5 grid size-11 shrink-0 place-items-center rounded-md text-muted hover:text-fg"
            >
              <X aria-hidden className="size-4" />
            </button>
          </div>
          <ul className="mt-1 max-h-48 overflow-y-auto text-body text-fg">
            {failures.map((f) => (
              <li key={f.rowId} className="py-1">
                Row {f.rowNumber}
                {f.sku && <span className="font-mono"> · {f.sku}</span>}: {f.reason}
              </li>
            ))}
          </ul>
        </section>
      )}

      <Tabs tabs={ACTION_TABS} value={action} onChange={setAction} ariaLabel="Rows" idBase="import-rows" className="mb-3" />
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3">
        {selectable && pendingRows.length > 0 ? (
          <Checkbox
            label="Select the waiting rows shown"
            checked={allSelected}
            indeterminate={someSelected && !allSelected}
            onChange={() => setSelected(allSelected ? new Set() : new Set(pendingRows.map((r) => r.id)))}
          />
        ) : (
          <span />
        )}
        <Checkbox label="Waiting only" checked={pendingOnly} onChange={(e) => setPendingOnly(e.target.checked)} />
      </div>

      <div id="import-rows-panel" role="tabpanel" aria-labelledby={`import-rows-tab-${action}`}>
        {rows.error ? (
          <ErrorState error={rows.error} onRetry={rows.reload} />
        ) : !rows.items || rows.loading ? (
          <ListSkeleton rows={4} />
        ) : rows.items.length === 0 ? (
          <EmptyState icon={FileSpreadsheet} title="No rows here" description={pendingOnly ? 'None of these rows are waiting.' : undefined} />
        ) : (
          <>
            <ul className="flex flex-col gap-2">
              {rows.items.map((row) => (
                <ImportRow
                  key={row.id}
                  row={row}
                  selectable={selectable && row.state === 'PENDING'}
                  selected={selected.has(row.id)}
                  onToggle={() => toggle(row.id)}
                />
              ))}
            </ul>
            <LoadMore hasMore={rows.hasMore} loading={rows.loadingMore} error={rows.loadMoreError} onLoadMore={rows.loadMore} />
          </>
        )}
      </div>

      <SelectionBar
        count={selected.size}
        busy={busy}
        onApprove={() => decideSelected('APPROVE')}
        onReject={() => decideSelected('REJECT')}
        onClear={() => setSelected(new Set())}
      />

      <Dialog
        open={Boolean(confirming)}
        onClose={() => setConfirm(null)}
        title={confirming?.title}
        description={confirming?.description}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirm(null)}>
              Not now
            </Button>
            <Button variant={confirming?.danger ? 'danger' : 'primary'} onClick={() => confirming?.run()}>
              {confirming?.button}
            </Button>
          </>
        }
      />
    </>
  );
}

function Stat({ label, value, hint, tone }) {
  return (
    <div className="rounded-lg border border-border bg-surface p-3 shadow-card">
      <dt className="text-meta text-muted">{label}</dt>
      <dd className={cn('mt-0.5 font-display text-figure tabular-nums', tone === 'danger' ? 'text-danger' : 'text-fg')}>{formatInteger(value)}</dd>
      <dd className="text-meta text-subtle">{hint}</dd>
    </div>
  );
}

/** Approved / rejected / failed / waiting, as a share of the rows that need a decision. */
function Progress({ progress }) {
  const parts = [
    { key: 'approved', label: 'Approved', value: progress.approved, className: 'bg-success' },
    { key: 'failed', label: 'Failed', value: progress.failed, className: 'bg-danger' },
    { key: 'rejected', label: 'Rejected', value: progress.rejected, className: 'bg-subtle' },
    { key: 'pending', label: 'Waiting', value: progress.pending, className: 'bg-surface-3' },
  ];
  const total = parts.reduce((sum, p) => sum + p.value, 0);
  if (!total) return null;
  return (
    <div className="mb-4">
      <div
        className="flex h-2 overflow-hidden rounded-full bg-surface-2"
        role="img"
        aria-label={parts.map((p) => `${p.label} ${p.value}`).join(', ')}
      >
        {parts.map((p) =>
          p.value ? (
            <motion.span
              key={p.key}
              className={p.className}
              initial={false}
              animate={{ width: `${(p.value / total) * 100}%` }}
              transition={{ duration: duration.slow, ease: ease.out }}
            />
          ) : null,
        )}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-meta text-muted" aria-hidden>
        {parts.map((p) => (
          <li key={p.key} className="flex items-center gap-1.5">
            <span className={cn('size-2 rounded-full', p.className)} />
            {p.label} {formatInteger(p.value)}
          </li>
        ))}
      </ul>
    </div>
  );
}

function ImportRow({ row, selectable, selected, onToggle }) {
  return (
    <li
      className={cn(
        'flex gap-1 rounded-lg border bg-surface py-3 pr-4 shadow-card transition-colors',
        selected ? 'border-primary' : 'border-border',
        !selectable && 'pl-4',
      )}
    >
      {selectable && (
        <Checkbox className="-my-1.5 self-start" aria-label={`Select row ${row.rowNumber}`} checked={selected} onChange={onToggle} />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-meta tabular-nums text-subtle">Row {row.rowNumber}</span>
          <span className="font-mono text-body text-fg">{row.sku ?? 'No SKU'}</span>
          <StatusBadge status={row.action} label={ACTION_LABELS[row.action]} />
          {row.state !== 'NOT_APPLICABLE' && <StatusBadge status={row.state} label={STATE_LABELS[row.state]} />}
          {row.productId && (row.state === 'APPROVED' || row.action === 'UPDATE' || row.action === 'UNCHANGED') && (
            <Link
              href={`/products/view?id=${row.productId}`}
              className="-my-3 ml-auto inline-flex h-11 items-center gap-1 rounded-md px-2 text-meta text-link hover:underline"
            >
              Product
              <ExternalLink aria-hidden className="size-3.5" />
            </Link>
          )}
        </div>

        {row.changes.length > 0 && (
          <dl className="mt-2 grid grid-cols-1 gap-x-4 gap-y-1.5 text-body sm:grid-cols-[minmax(8rem,max-content)_1fr]">
            {row.changes.map((c) => (
              <div key={c.field} className="contents">
                <dt className="text-muted">{c.label}</dt>
                <dd className="flex min-w-0 flex-wrap items-center gap-1.5 text-fg">
                  {c.before !== null && (
                    <>
                      <span className="break-words text-subtle line-through">{c.before}</span>
                      <ArrowRight aria-label="becomes" className="size-3.5 shrink-0 text-subtle" />
                    </>
                  )}
                  <span className="break-words">{c.after ?? <span className="text-subtle">{NOT_APPLICABLE}</span>}</span>
                </dd>
              </div>
            ))}
          </dl>
        )}

        {row.errors.length > 0 && (
          <ul className="mt-2 flex flex-col gap-1 text-body text-danger">
            {row.errors.map((e, i) => (
              <li key={`${e.column}-${i}`}>
                <span className="font-semibold">{e.column}:</span> {e.message}
              </li>
            ))}
          </ul>
        )}

        {row.failureReason && <p className="mt-2 text-body text-danger">{row.failureReason}</p>}
        {row.decidedBy && (
          <p className="mt-2 text-meta text-subtle">
            {STATE_LABELS[row.state]} by {row.decidedBy.email}
            {row.decidedAt && ` · ${formatDateTime(row.decidedAt)}`}
          </p>
        )}
      </div>
    </li>
  );
}

function SelectionBar({ count, busy, onApprove, onReject, onClear }) {
  return (
    <AnimatePresence>
      {count > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 24 }}
          transition={{ duration: duration.base, ease: ease.out }}
          className="sticky z-30 mt-4 rounded-xl border border-border bg-surface p-2 shadow-pop"
          style={{ bottom: 'calc(var(--toast-offset, 0px) + env(safe-area-inset-bottom) + 0.75rem)' }}
          role="region"
          aria-label="Selected rows"
        >
          <div className="flex items-center gap-2">
            <p className="shrink-0 pl-2 text-body font-semibold text-fg">{count} selected</p>
            <div className="flex flex-1 justify-end gap-1.5">
              <Button size="sm" icon={Check} loading={busy === 'selected-APPROVE'} disabled={Boolean(busy)} onClick={onApprove}>
                Approve
              </Button>
              <Button size="sm" variant="secondary" icon={X} loading={busy === 'selected-REJECT'} disabled={Boolean(busy)} onClick={onReject}>
                Reject
              </Button>
              <button
                type="button"
                aria-label="Clear selection"
                onClick={onClear}
                className="grid size-11 shrink-0 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-fg"
              >
                <X aria-hidden className="size-4" />
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function BackLink() {
  return (
    <Link href="/imports" className="-ml-2 mb-2 inline-flex h-11 items-center gap-1.5 rounded-md px-2 text-caption text-muted hover:text-fg">
      <ArrowLeft aria-hidden className="size-4" />
      Imports
    </Link>
  );
}
