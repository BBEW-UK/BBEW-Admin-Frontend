'use client';

import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';

import { cn } from '@/lib/cn';
import { duration, ease, slideVariants } from '@/lib/motion';

/**
 * Direction-aware content switcher: moving to a later index slides content in from the
 * right, moving back slides it in from the left. Pair with <Tabs> or a stepper.
 * See docs/animations.md#directional-slide.
 *
 * @param {{ index: number, panelKey: string, id?: string, labelledBy?: string }} props
 *   index: position of the active panel (decides the direction)
 *   panelKey: unique key of the active panel
 */
export function SlidePanels({ index, panelKey, id, labelledBy, className, children }) {
  // Derive direction from the previous index during render (no effect needed).
  const [prev, setPrev] = useState(index);
  const [direction, setDirection] = useState(0);
  if (index !== prev) {
    setDirection(index > prev ? 1 : -1);
    setPrev(index);
  }

  return (
    <div className={cn('relative overflow-x-clip', className)}>
      <AnimatePresence mode="popLayout" initial={false} custom={direction}>
        <motion.div
          key={panelKey}
          id={id}
          role={labelledBy ? 'tabpanel' : undefined}
          aria-labelledby={labelledBy}
          custom={direction}
          variants={slideVariants}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{ duration: duration.base, ease: ease.out }}
        >
          {children}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
