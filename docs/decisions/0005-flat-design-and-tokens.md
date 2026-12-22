# 0005: Flat design with swappable tokens

- **Status:** Accepted; theme values provisional
- **Date:** 2026-12-11

## Context

The brief says: no gradients, no shadows on backgrounds, mobile first, and the theme and
fonts are not decided yet.

## Decision

- All colours, radii, fonts and shell sizes are CSS variables in `src/app/globals.css`,
  exposed to Tailwind through `@theme inline`. Components use only those utilities, never
  raw hex values.
- Depth comes from borders and surface steps; buttons press by scaling to 0.96. There are no `shadow-*`
  utilities and no `bg-linear-*` or `bg-gradient-*` classes.
- Fonts are system stacks until the brand fonts are chosen.

## Consequences

- Changing the theme means editing one file. The dark theme (ADR 0006) redefines the
  same variables.
- Recheck colour contrast whenever the values change (see `docs/design-system.md`).
