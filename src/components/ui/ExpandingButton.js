'use client';

import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';

import { cn } from '@/lib/cn';
import { useFinePointer } from '@/lib/hooks/useMediaQuery';
import { spring } from '@/lib/motion';

/**
 * Icon button that widens to reveal its label on hover or keyboard focus.
 * On touch devices it is collapsed (icon only) unless `showLabelOnTouch` is set,
 * and the label is always available to screen readers via aria-label.
 * See docs/animations.md#expanding-buttons.
 */

const TONES = {
  neutral: 'bg-neutral-btn text-fg border-border-strong hover:bg-surface-2',
  primary: 'bg-primary text-primary-fg border-primary',
  danger: 'bg-neutral-btn text-danger border-border-strong hover:bg-danger-soft hover:border-danger',
};

export function ExpandingButton({
  icon: Icon,
  label,
  tone = 'neutral',
  size = 'md',
  showLabelOnTouch = false,
  className,
  onClick,
  disabled,
  type = 'button',
  ...props
}) {
  const finePointer = useFinePointer();
  const [active, setActive] = useState(false);
  const expanded = active || (!finePointer && showLabelOnTouch);
  const height = size === 'sm' ? 'h-9 min-w-9' : 'h-11 min-w-11';

  return (
    // No `layout` here: the label's width animation already widens the button smoothly,
    // and layout projection on buttons inside removable rows trips a motion 15.0.2 bug
    // (docs/known-issues.md).
    <motion.button
      type={type}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      onHoverStart={() => setActive(true)}
      onHoverEnd={() => setActive(false)}
      onFocus={(e) => setActive(e.currentTarget.matches(':focus-visible'))}
      onBlur={() => setActive(false)}
      whileTap={{ scale: 0.96 }}
      className={cn(
        'inline-flex items-center justify-center overflow-hidden rounded-full border px-2.5 text-body font-semibold',
        'disabled:cursor-not-allowed disabled:opacity-50',
        height,
        TONES[tone],
        className,
      )}
      {...props}
    >
      <span className="inline-flex">
        <Icon aria-hidden className={size === 'sm' ? 'size-4' : 'size-[18px]'} strokeWidth={2.2} />
      </span>
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.span
            key="label"
            aria-hidden
            initial={{ width: 0, opacity: 0, marginLeft: 0 }}
            animate={{ width: 'auto', opacity: 1, marginLeft: 6 }}
            exit={{ width: 0, opacity: 0, marginLeft: 0 }}
            transition={spring.snappy}
            className="overflow-hidden whitespace-nowrap pr-1"
          >
            {label}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}
