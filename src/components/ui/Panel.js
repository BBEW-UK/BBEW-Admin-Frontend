import { Check } from 'lucide-react';

import { cn } from '@/lib/cn';

/**
 * A titled card: the designs' content sections (record details, charts, forms).
 * @param {{ title?: React.ReactNode, description?: React.ReactNode, actions?: React.ReactNode,
 *   flush?: boolean, as?: string }} props  flush: no body padding (tables that reach the edges)
 */
export function Panel({ title, description, actions, flush = false, className, bodyClassName, children, as: Tag = 'section' }) {
  return (
    <Tag className={cn('min-w-0 rounded-lg border border-border bg-surface shadow-card', className)}>
      {(title || actions) && (
        <header className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2 border-b border-border px-4 py-3 sm:px-5">
          <div className="min-w-0 flex-1">
            {title && <h2 className="font-sans text-h5 font-medium text-fg">{title}</h2>}
            {description && <p className="mt-0.5 text-caption text-muted">{description}</p>}
          </div>
          {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={cn(!flush && 'p-4 sm:p-5', bodyClassName)}>{children}</div>
    </Tag>
  );
}

/**
 * Label / value pairs in a responsive grid.
 * @param {{ items: Array<{ label: string, value: React.ReactNode, wide?: boolean }>, columns?: 1 | 2 | 3 | 4 }} props
 */
export function DefinitionList({ items, columns = 2, className }) {
  const grid = { 1: 'grid-cols-1', 2: 'grid-cols-1 sm:grid-cols-2', 3: 'grid-cols-2 lg:grid-cols-3', 4: 'grid-cols-2 lg:grid-cols-4' }[columns];
  return (
    <dl className={cn('grid gap-x-5 gap-y-3 text-body', grid, className)}>
      {items.map((item) => (
        <div key={item.label} className={cn('min-w-0', item.wide && 'col-span-full')}>
          <dt className="text-meta text-muted">{item.label}</dt>
          <dd className="mt-0.5 break-words text-fg">{item.value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Vertical timeline (order lifecycle, activity history, refund progress).
 * state: 'done' (tick), 'current' (filled dot), 'upcoming' (hollow dot).
 * @param {{ items: Array<{ id?: string, label: React.ReactNode, detail?: React.ReactNode,
 *   meta?: React.ReactNode, state?: 'done' | 'current' | 'upcoming' }>, label: string }} props
 */
export function Timeline({ items, label, className }) {
  return (
    <ol aria-label={label} className={cn('flex flex-col', className)}>
      {items.map((item, i) => {
        const state = item.state ?? 'done';
        const last = i === items.length - 1;
        return (
          <li key={item.id ?? i} className="relative flex gap-3 pb-4 last:pb-0">
            {!last && <span aria-hidden className="absolute top-6 bottom-0 left-[11px] w-px bg-border" />}
            <span
              aria-hidden
              className={cn(
                'relative mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border',
                state === 'done' && 'border-success bg-success-soft text-success',
                state === 'current' && 'border-primary-ink bg-primary-soft',
                state === 'upcoming' && 'border-border-strong bg-surface',
              )}
            >
              {state === 'done' && <Check className="size-3.5" strokeWidth={2.6} />}
              {state === 'current' && <span className="size-2 rounded-full bg-primary-ink" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className={cn('text-caption', state === 'upcoming' ? 'text-muted' : 'text-fg')}>
                {item.label}
                {state === 'current' && <span className="sr-only"> (current)</span>}
              </p>
              {item.detail && <p className="mt-0.5 text-caption text-muted">{item.detail}</p>}
              {item.meta && <p className="mt-0.5 text-meta text-subtle">{item.meta}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Money summary (subtotal, discount, VAT, total). Values are pre-formatted strings.
 * @param {{ rows: Array<{ label: React.ReactNode, value: React.ReactNode, emphasis?: boolean, tone?: 'danger' | 'success' }> }} props
 */
export function TotalsList({ rows, className }) {
  return (
    <dl className={cn('grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-body', className)}>
      {rows.map((row, i) => (
        <div key={i} className={cn('contents', row.emphasis && '[&>*]:border-t [&>*]:border-border [&>*]:pt-2 [&>*]:text-body [&>*]:font-medium')}>
          <dt className={cn(row.emphasis ? 'text-fg' : 'text-muted')}>{row.label}</dt>
          <dd className={cn('text-right tabular-nums text-fg', row.tone === 'danger' && 'text-danger', row.tone === 'success' && 'text-success')}>{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Step indicator for wizards (create order, credit note, return request).
 * @param {{ steps: string[], current: number, label: string, onStep?: (index: number) => void }} props
 */
export function Stepper({ steps, current, label, onStep, className }) {
  return (
    <ol aria-label={label} className={cn('flex gap-2 overflow-x-auto pb-1 scrollbar-none', className)}>
      {steps.map((step, i) => {
        const state = i < current ? 'done' : i === current ? 'current' : 'upcoming';
        const content = (
          <>
            <span
              className={cn(
                'grid size-7 shrink-0 place-items-center rounded-full border text-meta font-medium',
                state === 'done' && 'border-success bg-success-soft text-success',
                state === 'current' && 'border-fg bg-fg text-bg',
                state === 'upcoming' && 'border-border-strong text-muted',
              )}
            >
              {state === 'done' ? <Check aria-hidden className="size-3.5" strokeWidth={2.6} /> : i + 1}
            </span>
            <span className={cn('whitespace-nowrap text-caption', state === 'upcoming' ? 'text-muted' : 'text-fg')}>{step}</span>
          </>
        );
        return (
          <li key={step} aria-current={state === 'current' ? 'step' : undefined} className="flex shrink-0 items-center gap-2">
            {onStep && i < current ? (
              <button type="button" onClick={() => onStep(i)} className="flex min-h-11 items-center gap-2 rounded-md pr-2 hover:bg-surface-2">
                {content}
              </button>
            ) : (
              <span className="flex min-h-11 items-center gap-2 pr-2">{content}</span>
            )}
            {i < steps.length - 1 && <span aria-hidden className="h-px w-6 bg-border-strong" />}
          </li>
        );
      })}
    </ol>
  );
}

/** Small "label: value" chip row for record meta (reference numbers, dates). */
export function MetaLine({ items, className }) {
  return (
    <p className={cn('flex flex-wrap gap-x-3 gap-y-1 text-caption text-muted', className)}>
      {items.filter(Boolean).map((item, i) => (
        <span key={i}>{item}</span>
      ))}
    </p>
  );
}
