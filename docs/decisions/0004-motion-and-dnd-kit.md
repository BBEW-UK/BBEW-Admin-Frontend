# 0004: motion and dnd-kit

- **Status:** Accepted (chosen by the project owner)
- **Date:** 2026-12-11

## Context

The brief asks for:

- a realistic button press
- sliding tab indicators
- number counters
- expanding cards
- magnetic buttons
- icon morphing
- buttons that expand on hover
- direction-aware slides
- animated sorting
- drag and drop for queues
- animated undo on delete

## Decision

- **motion** (`motion/react`) for springs, layout animation, `AnimatePresence` and shared
  `layoutId` indicators.
- **dnd-kit** (`@dnd-kit/core` and `@dnd-kit/sortable`) for drag and drop. It supports
  mouse, touch and the keyboard, and has screen-reader announcements.
- **lucide-react** for icons.
- The button press is plain CSS, so it works before JavaScript loads.

## Consequences

- Adds client JavaScript to the admin routes. Check the bundle size with `next build` output when it matters.
- motion 15.0.2 has a projection bug; see `docs/known-issues.md`.
- Don't combine motion `layout` with dnd-kit transforms on the same element.
