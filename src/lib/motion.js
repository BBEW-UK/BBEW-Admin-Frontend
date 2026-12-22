/**
 * Shared motion presets so every animation in the app feels like one system.
 * See docs/animations.md.
 */

export const spring = {
  /** Snappy UI feedback: tab indicators, toggles, icon swaps. */
  snappy: { type: 'spring', stiffness: 500, damping: 38, mass: 0.8 },
  /** Layout changes: expanding cards, sorting, list reflow. */
  layout: { type: 'spring', stiffness: 380, damping: 34 },
  /** Soft follow: magnetic buttons. */
  soft: { type: 'spring', stiffness: 220, damping: 18, mass: 0.6 },
  /** Sheets and drawers. */
  sheet: { type: 'spring', stiffness: 420, damping: 40 },
};

export const ease = {
  out: [0.22, 1, 0.36, 1],
  inOut: [0.65, 0, 0.35, 1],
};

export const duration = {
  fast: 0.15,
  base: 0.25,
  slow: 0.4,
};

/**
 * Direction-aware slide for content that changes "left/right" (tabs, steppers).
 * Use with <AnimatePresence custom={direction}> and variants={slideVariants}.
 */
export const slideVariants = {
  enter: (direction) => ({ x: direction >= 0 ? 48 : -48, opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (direction) => ({ x: direction >= 0 ? -48 : 48, opacity: 0 }),
};

/** Items entering/leaving a list (undo delete, queue changes). */
export const listItemVariants = {
  initial: { opacity: 0, height: 0, scale: 0.98 },
  animate: { opacity: 1, height: 'auto', scale: 1 },
  exit: { opacity: 0, height: 0, scale: 0.98, transition: { duration: duration.base } },
};
