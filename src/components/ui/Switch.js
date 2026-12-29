'use client';

import { useId } from 'react';

import { cn } from '@/lib/cn';

/**
 * On/off switch with its label and an optional explanation. The whole row is the touch
 * target.
 * @param {{ label: string, description?: React.ReactNode, checked: boolean,
 *   onChange: (checked: boolean) => void, disabled?: boolean, className?: string }} props
 */
export function Switch({ label, description, checked, onChange, disabled = false, className }) {
  const id = useId();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={`${id}-label`}
      aria-describedby={description ? `${id}-text` : undefined}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn('flex min-h-11 w-full items-start justify-between gap-4 rounded-md py-2 text-left disabled:cursor-not-allowed disabled:opacity-55', className)}
    >
      <span className="min-w-0">
        <span id={`${id}-label`} className="block text-body font-semibold text-fg">
          {label}
        </span>
        {description && (
          <span id={`${id}-text`} className="mt-0.5 block text-meta text-muted">
            {description}
          </span>
        )}
      </span>
      <span aria-hidden className={cn('flex h-6 w-11 shrink-0 items-center rounded-full border p-0.5 transition-colors', checked ? 'border-primary bg-primary' : 'border-border-strong bg-surface-3')}>
        <span className={cn('size-4.5 rounded-full transition-transform duration-200 ease-out motion-reduce:transition-none', checked ? 'translate-x-5 bg-primary-fg' : 'bg-subtle')} />
      </span>
    </button>
  );
}
