'use client';

import { CircleCheck, Download, FileImage, FileText, MessageSquareMore, XCircle } from 'lucide-react';
import { useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { ErrorState, Skeleton } from '@/components/ui/States';
import { errorMessage } from '@/lib/api/errors';
import { saveBlob } from '@/lib/download';
import { formatDate, formatDateTime, formatInteger, humanize } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { canDecide, tradeApplicationsService } from '@/lib/services/tradeApplications';

const DECISION_BUTTONS = [
  { to: 'APPROVED', label: 'Approve', icon: CircleCheck, variant: 'primary' },
  { to: 'MORE_INFORMATION_REQUIRED', label: 'Request info', icon: MessageSquareMore, variant: 'secondary' },
  { to: 'REJECTED', label: 'Reject', icon: XCircle, variant: 'danger' },
];

function fileSize(bytes) {
  if (bytes < 1024 * 1024) return `${formatInteger(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const personName = (p) => (p ? `${p.firstName} ${p.lastName}` : 'Unknown');

/**
 * Review panel for one application (GET /admin/trade-applications/:id): the form, the
 * account it belongs to, who submitted it, documents (downloaded through the API with
 * the session cookie) and every decision, including staff-only internal notes.
 */
export function ApplicationDetail({ applicationId, canApprove, onClose, onDecide }) {
  const detail = useResource(
    () => (applicationId ? tradeApplicationsService.get(applicationId) : Promise.resolve(null)),
    [applicationId],
  );
  const app = detail.data?.id === applicationId ? detail.data : null;
  const decisions = app ? DECISION_BUTTONS.filter((d) => canApprove && canDecide(app.status, d.to)) : [];

  return (
    <Dialog
      open={Boolean(applicationId)}
      onClose={onClose}
      size="lg"
      title={app ? (app.tradingName ?? app.legalName) : 'Trade application'}
      description={app ? `Submitted ${formatDateTime(app.submittedAt)}` : undefined}
      footer={
        decisions.length > 0 ? (
          <>
            {decisions.map((d) => (
              <Button key={d.to} variant={d.variant} icon={d.icon} onClick={() => onDecide(app, d.to)}>
                {d.label}
              </Button>
            ))}
          </>
        ) : undefined
      }
    >
      {detail.error ? (
        <ErrorState error={detail.error} onRetry={detail.reload} className="mb-4" />
      ) : !app ? (
        <div role="status" aria-label="Loading" className="flex flex-col gap-3 pb-4">
          <Skeleton className="h-20" />
          <Skeleton className="h-28" />
          <Skeleton className="h-24" />
        </div>
      ) : (
        <Body app={app} />
      )}
    </Dialog>
  );
}

function Body({ app }) {
  return (
    <div className="flex flex-col gap-5 pb-4">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={app.status} />
        {app.decidedAt && <span className="text-meta text-subtle">Decided {formatDate(app.decidedAt)}</span>}
      </div>

      <section aria-labelledby="application-company">
        <h3 id="application-company" className="mb-2 font-sans text-body font-medium text-fg">
          Business
        </h3>
        <dl className="grid grid-cols-1 gap-x-4 gap-y-3 text-body sm:grid-cols-2">
          <Item label="Legal name">{app.legalName}</Item>
          <Item label="Trading name">{app.tradingName ?? '—'}</Item>
          <Item label="Company number">{app.companyNumber ?? '—'}</Item>
          <Item label="VAT number">{app.vatNumber ?? '—'}</Item>
          <Item label="Phone">{app.phone ?? '—'}</Item>
          <Item label="Submitted by">
            {app.submittedBy ? (
              <>
                {personName(app.submittedBy)}
                <span className="block text-meta text-muted">{app.submittedBy.email}</span>
              </>
            ) : (
              '—'
            )}
          </Item>
          {app.businessDescription && (
            <div className="sm:col-span-2">
              <Item label="What the business does">{app.businessDescription}</Item>
            </div>
          )}
        </dl>
      </section>

      {app.account && (
        <section aria-labelledby="application-account" className="rounded-md border border-border bg-surface-2 p-3">
          <h3 id="application-account" className="font-sans text-body font-medium text-fg">
            Account: {app.account.name}
          </h3>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <StatusBadge status={app.account.accountType} />
            <StatusBadge status={app.account.accountStatus} label={`Account ${humanize(app.account.accountStatus).toLowerCase()}`} />
            <StatusBadge status={app.account.creditStatus} label={`Credit ${humanize(app.account.creditStatus).toLowerCase()}`} />
          </div>
        </section>
      )}

      <Documents app={app} />

      <section aria-labelledby="application-decisions">
        <h3 id="application-decisions" className="mb-2 font-sans text-body font-medium text-fg">
          Decisions
        </h3>
        {app.decisions.length === 0 ? (
          <p className="text-caption text-muted">No decision yet.</p>
        ) : (
          <ol className="flex flex-col gap-2">
            {app.decisions.map((d) => (
              <li key={d.id} className="rounded-md border border-border p-3 text-body">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={d.decision} />
                  <span className="ml-auto text-meta text-subtle">
                    {formatDateTime(d.decidedAt)}
                    {d.decidedBy && ` · ${personName(d.decidedBy)}`}
                  </span>
                </div>
                {d.message && (
                  <p className="mt-2 text-fg">
                    <span className="text-meta text-muted">To the customer: </span>
                    {d.message}
                  </p>
                )}
                {d.internalNote && (
                  <p className="mt-1.5 rounded bg-surface-2 px-2 py-1.5 text-fg">
                    <span className="text-meta text-muted">Internal note: </span>
                    {d.internalNote}
                  </p>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

function Documents({ app }) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(null);

  async function download(document) {
    setBusy(document.id);
    try {
      const blob = await tradeApplicationsService.downloadDocument(app.id, document.id);
      saveBlob(blob, document.fileName);
    } catch (error) {
      toast({ title: 'Download failed', description: errorMessage(error), tone: 'danger' });
    } finally {
      setBusy(null);
    }
  }

  return (
    <section aria-labelledby="application-documents">
      <h3 id="application-documents" className="mb-2 font-sans text-body font-medium text-fg">
        Documents ({app.documents.length})
      </h3>
      {app.documents.length === 0 ? (
        <p className="text-caption text-muted">No documents uploaded.</p>
      ) : (
        <ul className="divide-y divide-border rounded-md border border-border">
          {app.documents.map((document) => {
            const Icon = document.contentType === 'application/pdf' ? FileText : FileImage;
            return (
              <li key={document.id} className="flex items-center gap-3 p-3">
                <Icon aria-hidden className="size-5 shrink-0 text-muted" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-body text-fg">{document.fileName}</p>
                  <p className="text-meta text-muted">
                    {fileSize(document.sizeBytes)} · uploaded {formatDate(document.uploadedAt)}
                  </p>
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  icon={Download}
                  loading={busy === document.id}
                  onClick={() => download(document)}
                  aria-label={`Download ${document.fileName}`}
                />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Item({ label, children }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-meta text-muted">{label}</dt>
      <dd className="text-fg">{children}</dd>
    </div>
  );
}
