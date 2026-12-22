'use client';

import { LayoutGroup, motion } from 'motion/react';
import { useEffect, useId, useRef } from 'react';

import { cn } from '@/lib/cn';
import { spring } from '@/lib/motion';

/**
 * Tabs with a sliding indicator (shared layoutId animates between tabs).
 * Horizontally scrollable on small screens; the active tab scrolls into view.
 * Arrow keys / Home / End move between tabs (WAI-ARIA tabs pattern).
 * See docs/animations.md#tab-indicator-slider.
 *
 * @param {{
 *   tabs: Array<{ value: string, label: string, count?: number, icon?: React.ComponentType }>,
 *   value: string,
 *   onChange: (value: string) => void,
 *   variant?: 'pill' | 'underline',
 *   ariaLabel: string,
 *   idBase?: string,  // pass to link tabs with panels via aria-controls
 *   fullWidth?: boolean,
 * }} props
 */
export function Tabs({ tabs, value, onChange, variant = 'pill', ariaLabel, idBase, fullWidth = false, className }) {
  const groupId = useId();
  const listRef = useRef(null);

  useEffect(() => {
    const active = listRef.current?.querySelector('[aria-selected="true"]');
    active?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }, [value]);

  function onKeyDown(event) {
    const index = tabs.findIndex((t) => t.value === value);
    const keys = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 };
    if (!(event.key in keys)) return;
    event.preventDefault();
    const next = tabs[(keys[event.key] + tabs.length) % tabs.length];
    onChange(next.value);
    listRef.current?.querySelector(`[data-value="${CSS.escape(next.value)}"]`)?.focus();
  }

  const pill = variant === 'pill';

  return (
    <LayoutGroup id={groupId}>
      <div
        ref={listRef}
        role="tablist"
        aria-label={ariaLabel}
        onKeyDown={onKeyDown}
        className={cn(
          'scrollbar-none flex max-w-full overflow-x-auto',
          pill ? 'gap-1 rounded-lg border border-border bg-surface-2 p-1' : 'gap-1 border-b border-border',
          fullWidth ? 'w-full' : 'w-fit',
          className,
        )}
      >
        {tabs.map((tab) => {
          const selected = tab.value === value;
          const Icon = tab.icon;
          return (
            <button
              key={tab.value}
              type="button"
              role="tab"
              data-value={tab.value}
              id={idBase ? `${idBase}-tab-${tab.value}` : undefined}
              aria-controls={idBase ? `${idBase}-panel` : undefined}
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(tab.value)}
              className={cn(
                'relative flex shrink-0 items-center justify-center gap-2 whitespace-nowrap text-body font-medium transition-colors',
                pill ? 'h-9 rounded-md px-3.5' : 'h-11 px-3',
                fullWidth && 'flex-1',
                selected ? (pill ? 'text-fg' : 'text-primary-ink') : 'text-muted hover:text-fg',
              )}
            >
              {selected && (
                <motion.span
                  layoutId="indicator"
                  transition={spring.snappy}
                  aria-hidden
                  className={cn(
                    'absolute',
                    pill
                      ? 'inset-0 rounded-md border border-border-strong bg-surface'
                      : 'inset-x-2 -bottom-px h-[3px] rounded-full bg-primary',
                  )}
                />
              )}
              {Icon && <Icon aria-hidden className="relative size-4" />}
              <span className="relative">{tab.label}</span>
              {typeof tab.count === 'number' && (
                <span
                  className={cn(
                    'relative min-w-5 rounded-full px-1.5 text-meta tabular-nums',
                    selected ? 'bg-primary-soft text-primary-ink' : 'bg-surface-3 text-muted',
                  )}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </LayoutGroup>
  );
}
