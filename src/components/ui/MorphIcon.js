'use client';

import { AnimatePresence, motion } from 'motion/react';

import { cn } from '@/lib/cn';
import { spring } from '@/lib/motion';

/**
 * Icon morphing. See docs/animations.md#icon-morphing.
 *
 * <IconSwap>      cross-morphs between any two icons (rotate + scale + blur).
 * <MenuMorphIcon> true path morph: hamburger ⇄ close.
 * <SortArrowIcon> arrow that turns to show ascending ⇄ descending.
 */

export function IconSwap({ icon: Icon, iconKey, className, strokeWidth = 2.2 }) {
  return (
    <span className={cn('relative inline-grid size-5 place-items-center', className)}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={iconKey}
          initial={{ opacity: 0, scale: 0.4, rotate: -90, filter: 'blur(2px)' }}
          animate={{ opacity: 1, scale: 1, rotate: 0, filter: 'blur(0px)' }}
          exit={{ opacity: 0, scale: 0.4, rotate: 90, filter: 'blur(2px)' }}
          transition={spring.snappy}
          className="inline-grid place-items-center"
        >
          <Icon aria-hidden className="size-full" strokeWidth={strokeWidth} />
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

const MENU_PATHS = {
  top: { closed: 'M4 7 L20 7', open: 'M6 6 L18 18' },
  bottom: { closed: 'M4 17 L20 17', open: 'M6 18 L18 6' },
};

export function MenuMorphIcon({ open, className }) {
  const state = open ? 'open' : 'closed';
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      className={cn('size-6', className)}
    >
      <motion.path initial={false} animate={{ d: MENU_PATHS.top[state] }} transition={spring.snappy} />
      <motion.path
        d="M4 12 L20 12"
        initial={false}
        animate={{ opacity: open ? 0 : 1, scaleX: open ? 0.2 : 1 }}
        style={{ originX: '50%' }}
        transition={spring.snappy}
      />
      <motion.path initial={false} animate={{ d: MENU_PATHS.bottom[state] }} transition={spring.snappy} />
    </svg>
  );
}

export function SortArrowIcon({ direction, className }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn('size-5', className)}
    >
      <motion.g
        initial={false}
        animate={{ rotate: direction === 'asc' ? 0 : 180 }}
        style={{ originX: '50%', originY: '50%' }}
        transition={spring.snappy}
      >
        <path d="M12 19 L12 5" />
        <path d="M6 11 L12 5 L18 11" />
      </motion.g>
    </svg>
  );
}
