'use client';

import { ChevronDown } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useId, useState } from 'react';

import { cn } from '@/lib/cn';
import { duration, ease, spring } from '@/lib/motion';

/**
 * Card that expands in place to reveal details. The card animates its size with
 * `layout`, so siblings in a list glide out of the way instead of jumping.
 * Controlled (expanded + onExpandedChange) or uncontrolled (defaultExpanded).
 * See docs/animations.md#expanding-cards.
 *
 * @param {{
 *   summary: React.ReactNode,          // always-visible header content
 *   children: React.ReactNode,          // details shown when expanded
 *   actions?: React.ReactNode,          // controls beside the toggle (not inside it)
 *   leading?: React.ReactNode,          // e.g. a drag handle, before the toggle
 * }} props
 */
export function ExpandableCard({
  summary,
  children,
  actions,
  leading,
  expanded: controlled,
  onExpandedChange,
  defaultExpanded = false,
  className,
  layoutId,
  animateLayout = true, // turn off inside dnd-kit sortables (they own `transform`)
  ...rest
}) {
  const [uncontrolled, setUncontrolled] = useState(defaultExpanded);
  const expanded = controlled ?? uncontrolled;
  const contentId = useId();

  function toggle() {
    const next = !expanded;
    if (controlled === undefined) setUncontrolled(next);
    onExpandedChange?.(next);
  }

  return (
    <motion.article
      layout={animateLayout}
      layoutId={layoutId}
      transition={spring.layout}
      style={{ borderRadius: 16 }}
      className={cn(
        'overflow-hidden border bg-surface transition-colors',
        expanded ? 'border-border-strong' : 'border-border',
        className,
      )}
      {...rest}
    >
      <motion.div layout={animateLayout ? 'position' : false} className="flex items-stretch">
        {leading}
        <button
          type="button"
          onClick={toggle}
          aria-expanded={expanded}
          aria-controls={contentId}
          className="flex min-h-14 min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left"
        >
          <div className="min-w-0 flex-1">{summary}</div>
          <motion.span
            animate={{ rotate: expanded ? 180 : 0 }}
            transition={spring.snappy}
            className="grid size-8 shrink-0 place-items-center rounded-full bg-surface-2 text-muted"
          >
            <ChevronDown aria-hidden className="size-4" />
          </motion.span>
        </button>
        {actions && <div className="flex items-center gap-2 pr-3">{actions}</div>}
      </motion.div>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            key="content"
            id={contentId}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: duration.base, ease: ease.out }}
          >
            <div className="border-t border-border px-4 py-4">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.article>
  );
}
