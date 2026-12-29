'use client';

import { motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react';
import { useRef } from 'react';

import { cn } from '@/lib/cn';
import { useFinePointer } from '@/lib/hooks/useMediaQuery';
import { spring } from '@/lib/motion';

import { Button } from './Button';

/**
 * A Button that leans toward the pointer while it hovers nearby, then springs back.
 * Only on mouse/trackpad devices and when reduced motion is off; on touch it is a
 * normal pressable Button. See docs/animations.md#magnetic-buttons.
 *
 * @param {{ strength?: number }} props  Fraction of the pointer offset to follow (0–1).
 */
export function MagneticButton({ strength = 0.35, className, fullWidth = false, ...buttonProps }) {
  const finePointer = useFinePointer();
  const reduceMotion = useReducedMotion();
  const ref = useRef(null);
  const x = useSpring(useMotionValue(0), spring.soft);
  const y = useSpring(useMotionValue(0), spring.soft);
  const enabled = finePointer && !reduceMotion;

  function handleMove(event) {
    if (!enabled || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    x.set((event.clientX - (rect.left + rect.width / 2)) * strength);
    y.set((event.clientY - (rect.top + rect.height / 2)) * strength);
  }

  function reset() {
    x.set(0);
    y.set(0);
  }

  return (
    // The padded wrapper is the magnetic field: the pull starts before the edge.
    <motion.div
      ref={ref}
      onPointerMove={handleMove}
      onPointerLeave={reset}
      className={cn('-m-3 p-3', fullWidth ? 'flex' : 'inline-flex', className)}
    >
      <motion.div style={{ x, y }} className={fullWidth ? 'w-full' : 'inline-flex'}>
        <Button fullWidth={fullWidth} {...buttonProps} />
      </motion.div>
    </motion.div>
  );
}
