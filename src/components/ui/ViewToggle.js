'use client';

import { LayoutGrid, List } from 'lucide-react';

import { cn } from '@/lib/cn';

const VIEWS = [
  { value: 'list', label: 'Show as a list', icon: List },
  { value: 'cards', label: 'Show as cards', icon: LayoutGrid },
];

/**
 * Switches a list between rows and cards.
 * @param {{ value: 'list' | 'cards', onChange: (value: 'list' | 'cards') => void }} props
 */
export function ViewToggle({ value, onChange, className }) {
  return (
    <div role="group" aria-label="View" className={cn('flex h-11 shrink-0 items-center rounded-md border border-border bg-surface-2 p-1', className)}>
      {VIEWS.map(({ value: view, label, icon: Icon }) => (
        <button
          key={view}
          type="button"
          aria-pressed={value === view}
          aria-label={label}
          title={label}
          onClick={() => onChange(view)}
          className={cn(
            // The ::before reaches over the padding, so the touch target is 44px tall.
            'relative grid h-full w-11 place-items-center rounded-sm border transition-colors before:absolute before:inset-x-0 before:-inset-y-1.5',
            value === view ? 'border-border bg-surface text-link' : 'border-transparent text-muted hover:text-fg',
          )}
        >
          <Icon aria-hidden className="size-[18px]" />
        </button>
      ))}
    </div>
  );
}
