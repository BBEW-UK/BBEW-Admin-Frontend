'use client';

import { ArrowLeft, SearchX } from 'lucide-react';
import { useSearchParams } from 'next/navigation';

import { BackLink } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/States';
import { cn } from '@/lib/cn';
import { useResource } from '@/lib/hooks/useResource';

/**
 * Loads the record named by `?id=` with `get(id)` and renders `children(record, resource)`
 * once it arrives. Pages render this inside <Suspense> (it reads search params).
 *
 * @param {{ get: (id: string) => Promise<any>, backHref: string, backLabel: string, noun: string,
 *   children: (record: any, resource: ReturnType<typeof useResource>) => React.ReactNode }} props
 */
export function RecordLoader({ get, backHref, backLabel, noun, children }) {
  const id = useSearchParams().get('id');
  const record = useResource(() => (id ? get(id) : Promise.resolve(null)), [id]);

  if (!id || record.error?.code === 'NOT_FOUND' || (record.data === null && !record.loading)) {
    return (
      <EmptyState
        icon={SearchX}
        title={`${noun} not found`}
        description="It may have been removed, or the link is incomplete."
        action={
          <Button variant="secondary" icon={ArrowLeft} href={backHref}>
            {backLabel}
          </Button>
        }
      />
    );
  }
  if (record.error) return <ErrorState error={record.error} onRetry={record.reload} />;
  if (!record.data) return <RecordSkeleton />;
  return children(record.data, record);
}

/**
 * Header of a record page: back link, title with badges, meta line and actions.
 * @param {{ backHref: string, backLabel: string, eyebrow?: string, title: React.ReactNode,
 *   badges?: React.ReactNode, meta?: React.ReactNode, actions?: React.ReactNode }} props
 */
export function RecordHeader({ backHref, backLabel, eyebrow, title, badges, meta, actions, className }) {
  return (
    <div className={cn('mb-5 lg:mb-6', className)}>
      <BackLink href={backHref} label={backLabel} />
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-64">
          {eyebrow && <p className="text-meta font-semibold tracking-wide text-muted uppercase">{eyebrow}</p>}
          <h1 className="font-display text-title tracking-[-0.3px] text-fg lg:tracking-[-0.5px]">{title}</h1>
          {badges && <div className="mt-2 flex flex-wrap gap-1.5">{badges}</div>}
          {meta && <div className="mt-2">{meta}</div>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2 max-sm:has-[>.w-full]:w-full">{actions}</div>}
      </div>
    </div>
  );
}

export function RecordSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="flex flex-col gap-4">
      <Skeleton className="h-4 w-32" />
      <Skeleton className="h-9 w-72 max-w-full" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Skeleton className="h-64 lg:col-span-2" />
        <Skeleton className="h-64" />
      </div>
    </div>
  );
}

/** Main + side column layout of record pages (side column stacks under on phones). */
export function RecordColumns({ main, side }) {
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3 lg:gap-5">
      <div className="flex min-w-0 flex-col gap-4 lg:col-span-2 lg:gap-5">{main}</div>
      <div className="flex min-w-0 flex-col gap-4 lg:gap-5">{side}</div>
    </div>
  );
}
