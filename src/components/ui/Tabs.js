'use client';

import { LayoutGroup, motion } from 'motion/react';
import { useEffect, useId, useRef } from 'react';

import { cn } from '@/lib/cn';
import { spring } from '@/lib/motion';

/**
 * Status colours for tabs that stand for a status (e.g. account status): a dot before
 * the label and a tinted count. The label always names the status, so colour is never
 * the only signal.
 */
const TONE_DOTS = { success: 'bg-success', warning: 'bg-warning', danger: 'bg-danger', neutral: 'bg-border-strong' };
const TONE_COUNTS = {
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  neutral: 'bg-surface-3 text-muted',
};

/**
 * Tabs with a sliding indicator (shared layoutId animates between tabs).
 * Horizontally scrollable on small screens; the active tab scrolls into view.
 * Arrow keys / Home / End move between tabs (WAI-ARIA tabs pattern).
 * See docs/animations.md#tab-indicator-slider.
 *
 * @param {{
 *   tabs: Array<{ value: string, label: string, count?: number, icon?: React.ComponentType,
 *     tone?: 'success' | 'warning' | 'danger' | 'neutral' }>,
 *   value: string,
 *   onChange: (value: string) => void,
 *   variant?: 'pill' | 'underline',
 *   ariaLabel: string,
 *   idBase?: string,  // pass to link tabs with panels via aria-controls
 *   fullWidth?: boolean,   (tabs share the full width; they scroll when they don't fit)
 * }} props
 */
export function Tabs({ tabs, value, onChange, variant = 'pill', ariaLabel, idBase, fullWidth = false, className }) {
  const groupId = useId();
  const listRef = useRef(null);

  useEffect(() => {
    // Scroll the tab list only: scrollIntoView would also scroll the page to tabs further down.
    const list = listRef.current;
    const active = list?.querySelector('[aria-selected="true"]');
    if (!active) return;
    const tab = active.getBoundingClientRect();
    const box = list.getBoundingClientRect();
    if (tab.left < box.left) list.scrollBy({ left: tab.left - box.left - 8, behavior: 'smooth' });
    else if (tab.right > box.right) list.scrollBy({ left: tab.right - box.right + 8, behavior: 'smooth' });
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
          pill && 'gap-1 rounded-lg border border-border bg-surface-2 p-1',
          variant === 'underline' && 'gap-6 border-b border-border sm:gap-8',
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
                'relative flex shrink-0 items-center justify-center gap-2 whitespace-nowrap text-body font-semibold transition-colors',
                // The ::before reaches over the 4px padding, so the touch target is 44px tall.
                pill && 'h-9 rounded-md px-3.5 before:absolute before:inset-x-0 before:-inset-y-1',
                variant === 'underline' && 'h-12 px-0.5',
                fullWidth && 'flex-1',
                selected ? 'text-fg' : 'text-muted hover:text-fg',
              )}
            >
              {selected && (
                <motion.span
                  layoutId="indicator"
                  transition={spring.snappy}
                  aria-hidden
                  className={cn(
                    'absolute',
                    pill && 'inset-0 rounded-md border border-border-strong bg-field',
                    variant === 'underline' && 'inset-x-0 bottom-0 h-[3px] rounded-full bg-primary',
                  )}
                />
              )}
              {Icon && <Icon aria-hidden className="relative size-4" />}
              {tab.tone && <span aria-hidden className={cn('relative size-2 rounded-full', TONE_DOTS[tab.tone])} />}
              <span className="relative">{tab.label}</span>
              {typeof tab.count === 'number' && (
                <span
                  className={cn(
                    'relative grid h-6 min-w-7 place-items-center rounded-sm px-1.5 text-meta tabular-nums',
                    tab.tone ? TONE_COUNTS[tab.tone] : selected ? 'bg-primary text-primary-fg' : 'bg-surface-3 text-muted',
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
