'use client';

import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';

import { cn } from '@/lib/cn';

/**
 * Native checkbox, drawn by the `checkbox` class in globals.css (6px corners), with a 44px tap area. Without `label` it needs an `aria-label`.
 * `indeterminate` shows the mixed state (e.g. "some rows selected").
 *
 * @param {{ label?: React.ReactNode, description?: React.ReactNode, indeterminate?: boolean,
 *   boxed?: boolean } & React.InputHTMLAttributes<HTMLInputElement>} props
 *   boxed: draws a bordered card that highlights when checked (option lists).
 */
export const Checkbox = forwardRef(function Checkbox(
  { label, description, indeterminate = false, boxed = false, className, checked, disabled, ...props },
  ref,
) {
  const inputRef = useRef(null);
  useImperativeHandle(ref, () => inputRef.current);
  useEffect(() => {
    if (inputRef.current) inputRef.current.indeterminate = indeterminate;
  }, [indeterminate]);

  const input = (
    <input
      ref={inputRef}
      type="checkbox"
      checked={checked}
      disabled={disabled}
      className={cn('checkbox', label && 'mt-px')}
      {...props}
    />
  );

  if (!label) {
    return <span className={cn('grid size-11 shrink-0 place-items-center', className)}>{input}</span>;
  }

  return (
    <label
      className={cn(
        'flex min-h-11 cursor-pointer items-start gap-3 py-2.5 text-body',
        boxed && 'rounded-md border px-3 transition-colors',
        boxed && (checked ? 'border-primary bg-primary-soft' : 'border-border hover:bg-surface-2'),
        disabled && 'cursor-not-allowed opacity-55',
        className,
      )}
    >
      {input}
      <span className="min-w-0">
        <span className="block font-semibold text-fg">{label}</span>
        {description && <span className="mt-0.5 block text-meta text-muted">{description}</span>}
      </span>
    </label>
  );
});
