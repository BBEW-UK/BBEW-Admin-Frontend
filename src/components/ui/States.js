'use client';

import { CircleAlert, Hourglass, Inbox, RefreshCw } from 'lucide-react';

import { ApiNotAvailableError, errorMessage } from '@/lib/api/errors';
import { cn } from '@/lib/cn';

import { Button } from './Button';

export function Skeleton({ className }) {
  return <div aria-hidden className={cn('animate-pulse rounded-md bg-surface-3', className)} />;
}

/** N placeholder rows shaped like list cards. */
export function ListSkeleton({ rows = 5, className }) {
  return (
    <div role="status" aria-label="Loading" className={cn('flex flex-col gap-3', className)}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 rounded-lg border border-border bg-surface p-4">
          <Skeleton className="size-10 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-3 w-1/3" />
          </div>
          <Skeleton className="h-6 w-16 rounded-full" />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, description, action, className }) {
  return (
    <div
      className={cn(
        'flex flex-col items-center gap-3 rounded-lg border border-dashed border-border-strong bg-surface px-6 py-12 text-center',
        className,
      )}
    >
      <span className="grid size-12 place-items-center rounded-full bg-surface-2 text-muted">
        <Icon aria-hidden className="size-6" />
      </span>
      <div className="flex flex-col gap-1">
        <p className="font-semibold text-fg">{title}</p>
        {description && <p className="max-w-sm text-caption text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

/**
 * Error display for a failed load. ApiNotAvailableError (live mode, module API not built
 * yet) gets an explanatory "waiting on backend" state instead of a retry prompt.
 */
export function ErrorState({ error, onRetry, className }) {
  if (error instanceof ApiNotAvailableError) {
    return (
      <EmptyState
        icon={Hourglass}
        className={className}
        title={`${error.module} API not available yet`}
        description={`This screen is built, but the backend ${error.module.toLowerCase()} module arrives in ${error.phase}. Run the panel with NEXT_PUBLIC_API_MODE=mock to use sample data meanwhile.`}
      />
    );
  }
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-start gap-3 rounded-lg border border-danger/40 bg-danger-soft p-4 sm:flex-row sm:items-center',
        className,
      )}
    >
      <CircleAlert aria-hidden className="size-5 shrink-0 text-danger" />
      <p className="flex-1 text-body text-fg">{errorMessage(error)}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" icon={RefreshCw} onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

/**
 * "Load more" under a cursor-paginated list. Renders nothing when there is no next page.
 * A failed load shows its message and lets the user try again.
 */
export function LoadMore({ hasMore, loading, error, onLoadMore, className }) {
  if (!hasMore) return null;
  return (
    <div className={cn('mt-3 flex flex-col items-center gap-2', className)}>
      {error && <p role="alert" className="text-body text-danger">{errorMessage(error)}</p>}
      <Button variant="secondary" onClick={onLoadMore} loading={loading}>
        {error ? 'Try again' : 'Load more'}
      </Button>
    </div>
  );
}
