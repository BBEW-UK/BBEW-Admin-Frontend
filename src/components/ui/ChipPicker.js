'use client';

import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useId } from 'react';

import { cn } from '@/lib/cn';
import { duration } from '@/lib/motion';

import { Select } from './Select';

/**
 * Multi-select as removable chips plus an "Add…" dropdown (`Select`: a list on desktop,
 * a bottom sheet on phones). `options` are every choice; chosen ones are hidden from it.
 *
 * @param {{ label: string, options: Array<{ value: string, label: string }>, value: string[],
 *   onChange: (value: string[]) => void, max?: number, placeholder?: string, hint?: string,
 *   error?: string, disabled?: boolean, emptyText?: string }} props
 *   An option may have a `colour` (product tags): its chip shows a dot in it.
 */
export function ChipPicker({ label, options, value, onChange, max, placeholder = 'Add…', hint, error, disabled = false, emptyText, className }) {
  const id = useId();
  const byValue = new Map(options.map((o) => [o.value, o]));
  const remaining = options.filter((o) => !value.includes(o.value));
  const full = max !== undefined && value.length >= max;

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-label text-fg">
        {label}
      </label>
      <ul className="flex min-h-6 flex-wrap gap-1.5" aria-label={`${label}: chosen`}>
        <AnimatePresence initial={false}>
          {value.map((v) => (
            <motion.li
              key={v}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: duration.fast }}
              className="flex h-8 items-center gap-1 rounded-full border border-border bg-surface-2 pr-1 pl-3 text-body text-fg"
            >
              {byValue.get(v)?.colour && <span aria-hidden className="mr-1 size-2.5 shrink-0 rounded-full" style={{ backgroundColor: byValue.get(v).colour }} />}
              <span className="max-w-56 truncate">{byValue.get(v)?.label ?? 'Unknown'}</span>
              {!disabled && (
                <button
                  type="button"
                  onClick={() => onChange(value.filter((x) => x !== v))}
                  aria-label={`Remove ${byValue.get(v)?.label ?? 'item'}`}
                  className="grid size-6 place-items-center rounded-full text-muted hover:bg-surface-3 hover:text-fg"
                >
                  <X aria-hidden className="size-3.5" />
                </button>
              )}
            </motion.li>
          ))}
        </AnimatePresence>
        {value.length === 0 && emptyText && <li className="text-caption text-subtle">{emptyText}</li>}
      </ul>
      {!disabled && (
        <Select
          id={id}
          value=""
          title={label}
          disabled={full || remaining.length === 0}
          error={Boolean(error)}
          aria-describedby={hint || error ? `${id}-note` : undefined}
          onChange={(e) => e.target.value && onChange([...value, e.target.value])}
          options={[
            {
              value: '',
              label: full ? `Maximum of ${max} reached` : remaining.length === 0 ? 'Nothing more to add' : placeholder,
              disabled: true,
            },
            ...remaining.map(({ colour: _colour, ...option }) => option),
          ]}
        />
      )}
      {(error || hint) && (
        <p id={`${id}-note`} className={cn('text-caption', error ? 'font-semibold text-danger' : 'text-muted')}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}
