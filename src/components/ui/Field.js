'use client';

import { Eye, EyeOff } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { forwardRef, useId, useState } from 'react';

import { cn } from '@/lib/cn';
import { duration } from '@/lib/motion';

import { IconSwap } from './MorphIcon';
import { Select } from './Select';

/**
 * Labelled text input with hint and animated error. Inputs use 16px text so iOS Safari
 * does not zoom on focus. type="password" adds a show/hide toggle with an icon morph.
 */
export const TextField = forwardRef(function TextField(
  { label, hideLabel = false, hint, error, type = 'text', className, inputClassName, icon: Icon, ...props },
  ref,
) {
  const id = useId();
  const [reveal, setReveal] = useState(false);
  const isPassword = type === 'password';
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {label && (
        <label htmlFor={id} className={hideLabel ? 'sr-only' : 'text-label font-medium text-fg'}>
          {label}
        </label>
      )}
      <div className="relative">
        {Icon && (
          <Icon aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-[18px] -translate-y-1/2 text-subtle" />
        )}
        <input
          ref={ref}
          id={id}
          type={isPassword && reveal ? 'text' : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            'h-11 w-full rounded-md border bg-surface px-3 text-body text-fg outline-none transition-colors placeholder:text-subtle',
            'focus:border-focus focus:ring-3 focus:ring-focus/25 focus-visible:outline-none',
            error ? 'border-danger' : 'border-border-strong',
            Icon && 'pl-10',
            isPassword && 'pr-11',
            inputClassName,
          )}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setReveal((r) => !r)}
            aria-label={reveal ? 'Hide password' : 'Show password'}
            aria-pressed={reveal}
            className="absolute top-1/2 right-1 grid size-9 -translate-y-1/2 place-items-center rounded-md text-muted hover:bg-surface-2"
          >
            <IconSwap icon={reveal ? EyeOff : Eye} iconKey={reveal ? 'hide' : 'show'} className="size-[18px]" />
          </button>
        )}
      </div>
      {hint && !error && (
        <p id={`${id}-hint`} className="text-caption text-muted">
          {hint}
        </p>
      )}
      <AnimatePresence initial={false}>
        {error && (
          <motion.p
            id={`${id}-error`}
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: duration.fast }}
            className="text-body font-medium text-danger"
          >
            {error}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
});

export const TextArea = forwardRef(function TextArea({ label, hint, error, className, ...props }, ref) {
  const id = useId();
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {label && (
        <label htmlFor={id} className="text-label font-medium text-fg">
          {label}
        </label>
      )}
      <textarea
        ref={ref}
        id={id}
        rows={3}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        className={cn(
          'w-full resize-y rounded-md border bg-surface px-3 py-2.5 text-body text-fg outline-none transition-colors focus:border-focus focus:ring-3 focus:ring-focus/25',
          error ? 'border-danger' : 'border-border-strong',
        )}
        {...props}
      />
      {hint && !error && (
        <p id={`${id}-hint`} className="text-caption text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-body font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
});

/**
 * Labelled dropdown (see `Select`: a styled list on desktop, a bottom sheet on phones).
 * `label` can be visually hidden with `hideLabel` when the context makes it obvious; it
 * is still read out and titles the phone sheet. `onChange` receives `{ target: { value } }`
 * like a native select.
 *
 * @param {{ label: string, options: Array<{ value: string, label: string, disabled?: boolean, depth?: number }>,
 *   value: string, onChange?: (event: { target: { value: string } }) => void, hideLabel?: boolean,
 *   hint?: string, error?: string, size?: 'md' | 'sm', disabled?: boolean }} props
 */
export const SelectField = forwardRef(function SelectField(
  { label, options, hideLabel = false, hint, error, className, size = 'md', ...props },
  ref,
) {
  const id = useId();
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'text-label font-medium text-fg'}>
        {label}
      </label>
      <Select
        ref={ref}
        id={id}
        options={options}
        size={size}
        error={Boolean(error)}
        title={label}
        aria-describedby={describedBy}
        {...props}
      />
      {hint && !error && (
        <p id={`${id}-hint`} className="text-caption text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-body font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
});
