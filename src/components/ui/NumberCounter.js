'use client';

import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { useEffect } from 'react';

import { formatInteger } from '@/lib/format';
import { ease } from '@/lib/motion';

/**
 * Counts from the previous value to the new one. Starts at 0 on first mount.
 * Screen readers get the final value only (the animated text is aria-hidden).
 * See docs/animations.md#number-counter.
 *
 * @param {{ value: number | string, format?: (n: number) => string, durationMs?: number }} props
 */
export function NumberCounter({ value, format = formatInteger, durationMs = 900, className }) {
  const target = Number(value) || 0;
  const reduceMotion = useReducedMotion();
  const motionValue = useMotionValue(0);
  const text = useTransform(motionValue, (v) => format(v));

  useEffect(() => {
    if (reduceMotion) {
      motionValue.set(target);
      return undefined;
    }
    const controls = animate(motionValue, target, { duration: durationMs / 1000, ease: ease.out });
    return () => controls.stop();
  }, [target, reduceMotion, durationMs, motionValue]);

  return (
    <span className={className}>
      <motion.span aria-hidden className="tabular-nums">
        {text}
      </motion.span>
      <span className="sr-only">{format(target)}</span>
    </span>
  );
}
