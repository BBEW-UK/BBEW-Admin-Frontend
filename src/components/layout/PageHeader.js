import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';

import { cn } from '@/lib/cn';

/** "← Back to …" link above a page title (sub-pages and record pages). */
export function BackLink({ href, label }) {
  return (
    <Link href={href} className="-ml-2 mb-2 inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-caption font-semibold text-link hover:underline">
      <ArrowLeft aria-hidden className="size-4" />
      {label}
    </Link>
  );
}

/**
 * Page title block. Actions sit beside the title at every size (keep them compact:
 * icon buttons or a small select); wide action sets wrap under the title on phones.
 * Sub-pages of a module pass `back` ({ href, label }) for a link back to the module.
 * `display` sets the title at the guide's larger H1 size (the dashboard greeting).
 */
export function PageHeader({ eyebrow, title, description, actions, back, display = false, className }) {
  return (
    <div className={cn('mb-5 lg:mb-7', className)}>
      {back && <BackLink href={back.href} label={back.label} />}
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-56">
          {eyebrow && <p className="text-meta font-semibold tracking-wide text-muted uppercase">{eyebrow}</p>}
          <h1 className={cn('font-display tracking-[-0.3px] text-fg lg:tracking-[-0.5px]', display ? 'text-display' : 'text-title')}>{title}</h1>
          {description && <p className="mt-1 max-w-2xl text-caption text-muted">{description}</p>}
        </div>
        {actions && <div className="flex max-w-full shrink-0 flex-wrap items-center gap-2 max-sm:has-[>.w-full]:w-full">{actions}</div>}
      </div>
    </div>
  );
}
