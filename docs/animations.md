# Animations

All motion uses `motion/react` and the shared presets in `src/lib/motion.js`. Open `/ui-kit`
to see every pattern on one page.

## Principles

- **Motion explains change.** It shows where something came from or went, and what caused
  it. It is not decoration.
- **Fast.** UI feedback finishes in under 250ms; layout changes use springs that settle in
  about 300ms.
- **Interruptible.** Springs and layout animations take over from wherever they are, so
  they can be retargeted mid-flight without jumping.
- **Respect reduced motion.** `<MotionConfig reducedMotion="user">` in `app/providers.js`
  turns transforms off when the OS asks. Magnetic buttons are off completely in that case,
  and counters jump straight to their value.
- **Animate transforms and opacity.** Animate height only for expanding content.

## Presets (`src/lib/motion.js`)

| Preset | Use |
| ------ | --- |
| `spring.snappy` | Tab indicators, toggles, icon swaps |
| `spring.layout` | Expanding cards, sorting, list reflow |
| `spring.soft` | Magnetic follow |
| `spring.sheet` | Dialogs, drawers, bottom sheets |
| `slideVariants` | Content that moves left or right (use with `custom={direction}`) |
| `listItemVariants` | Items entering or leaving a list |

## Patterns and where they are used

| Pattern | Component | Where |
| ------- | --------- | ----- |
| Button press that looks real | `Button`: flat (no shadow or lip); scales 1.00 → 0.96 while pressed and back to 1.00 on release. CSS only, so it also works before JavaScript loads. Other pressables (`ExpandingButton`, sort chips, toast Undo) use the same 0.96. | Everywhere |
| Sliding tab indicator | `Tabs`: shared `layoutId` | Dashboard period, Products status, Orders group, Customers type, Settings |
| Number counter | `NumberCounter` | KPI cards on every screen, dashboard queue counts, trade board column counts |
| KPI cards | `KpiGrid`: cards fade up with a short stagger; clickable cards lift on hover and press to 0.98; "Show all figures" opens with a height spring and a turning chevron | Every list screen, Dashboard, Settings |
| Expanding cards | `ExpandableCard` | Orders, Customers, Approval queue |
| Magnetic buttons | `MagneticButton` | Dashboard "Review queue" (`fullWidth`, with a gentler pull) |
| Icon morphing | `MenuMorphIcon`, `IconSwap`, `SortArrowIcon` | Mobile menu, password show/hide, health-check result, sort direction |
| Buttons that expand on hover | `ExpandingButton` | Product row actions |
| Content slides in the direction of travel | `SlidePanels` | Orders and Customers tabs, Settings tabs, forgot/reset password steps |
| Animated sorting | `motion.li layout` | Products, Customers |
| Drag and drop | dnd-kit | Trade applications board, Approval queue |
| Animated undo for delete | `useToast().undoable` with list exit/enter | Products |
| Shake on error | `LoginView` | Sign-in |
| Dropdown opens | `Select`: list fades and scales in from the field (springs like the account menu), chevron turns; bottom sheet slides up on phones | Every dropdown |
| Theme switch | `ThemeToggle` (sun ⇄ moon morph) + circular reveal | Mobile and desktop top bars, Settings → Appearance (sliding selection ring) |
| Current stage | `Timeline` (current item): a ring expands and fades from the 32px yellow marker every 1.8s and the marker pulses gently (CSS keyframes `stage-ring` and `stage-pulse` in `globals.css`, `motion-safe:` only) | Every vertical timeline with a current step (fulfilment, baskets) |
| Current order stage | `ProgressSteps`: a fine ring expands and fades over 2s around the 50px yellow marker (`step-ring`, `motion-safe:` only) | Order detail |
| Chart series switch | `TradingOverview`: the chart is keyed by series and period, so it draws in again; the totals count to their new values | Dashboard "Trading overview" |
| Sidebar collapse | CSS: the sidebar width and the content's left padding ease over 200ms (off with reduced motion); labels are clipped as the width changes | Desktop shell (top-bar button beside the breadcrumb) |

## Undo delete: how it works

1. The row is removed from local state straight away, with an exit animation.
2. A toast appears: "Product deleted · Undo". A countdown bar shows the time left (6s),
   and it pauses while the toast is hovered or focused.
3. If **Undo** is pressed, the row comes back at its original position with an enter
   animation. No API call is made.
4. If the timer runs out, the toast is dismissed, a newer toast pushes it out of view, or
   the page is hidden (`pagehide`), `onCommit` runs the API call.
5. If the commit fails, the row is restored and an error toast explains why.

This makes deleting feel instant and reversible without a confirmation dialog. Use a
confirmation dialog instead for actions that can't be undone on the server (for example,
signing out everywhere).

## Theme switch

- **Icon:** one SVG. The core circle grows from sun-size to moon-size, a masked "bite"
  slides in to cut the crescent, and the rays rotate and fade out. It's driven by CSS on
  `[data-theme]` (`globals.css`), not React state, so it's correct before hydration and
  animates whenever the theme changes, including from Settings or another tab.
- **Reveal:** `setTheme(pref, { origin })` uses `document.startViewTransition`. The new
  theme grows as a circle (`clip-path`) from the click point, or from the control's centre
  for keyboard use, over 480ms. The `.theme-switching` class on `<html>` turns off the
  default cross-fade for this transition only.
- **Fallbacks:** if the browser has no View Transitions API, or reduced motion is on,
  the theme switches instantly. Reduced motion also stops the icon morph.

## Drag and drop

- Use **dnd-kit**. It supports mouse, touch and the keyboard, and it announces moves to
  screen readers.
- Sensors:
  - Mouse: activates after 6px of movement, so clicks still work.
  - Touch: activates after a 220ms press, so the page can still scroll.
  - Keyboard: Space or Enter, then the arrow keys.
- Every drag has an alternative that doesn't need dragging: the "Move to…" menu on trade
  cards, and keyboard reordering in the approval queue.
- Controls inside a draggable card (selects, buttons) must stop `pointerdown`,
  `touchstart`, `mousedown` and `keydown` from reaching the drag listeners.
- Don't put motion `layout` on an element that dnd-kit is moving: the two fight over
  `transform`. `ExpandableCard` has `animateLayout={false}` for this case.

## Gotchas

- **motion 15.0.2 projection bug.** If an element with the `layout` prop is inside a
  parent that is leaving (`AnimatePresence`) while a hover animation is running, motion
  throws `Cannot read properties of undefined (reading 'x')`. To avoid it, keep `layout`
  off small controls inside list rows that can leave. See
  [known-issues.md](known-issues.md).
- **Activity.** When you navigate away, the previous route is hidden, not unmounted.
  Anything open (menus, dialogs) must close in a `useLayoutEffect` cleanup, or it will
  still be open when the user comes back.
- **Prerendering.** Never read `window`, `matchMedia` or the time during render. Use
  `useMediaQuery` (built on `useSyncExternalStore`) or an effect.
