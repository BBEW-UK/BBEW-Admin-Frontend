import { cn } from '@/lib/cn';

/**
 * Two parts of a whole as one bar, each named with its percentage above its end.
 * @param {{ label: string, left: { label: string, percent: number },
 *   right: { label: string, percent: number }, className?: string }} props
 */
export function SplitBar({ label, left, right, className }) {
  return (
    <div role="group" aria-label={label} className={cn('flex flex-col gap-2', className)}>
      <p className="flex justify-between gap-3 text-body tabular-nums">
        <span className="text-fg">
          {left.label} {left.percent}%
        </span>
        <span className="text-muted">
          {right.label} {right.percent}%
        </span>
      </p>
      <div aria-hidden className="flex h-3 gap-0.5 overflow-hidden rounded-full">
        <span className="bg-primary transition-[width] duration-500 ease-out motion-reduce:transition-none" style={{ width: `${left.percent}%` }} />
        <span className="min-w-0 flex-1 bg-surface-3" />
      </div>
    </div>
  );
}
