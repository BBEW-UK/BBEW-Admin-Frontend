# 0013: Style guide applied strictly

- **Status:** Partly superseded by [0016](0016-client-admin-review.md). Accepted (each point below chosen by the project owner). Supersedes the
  weight, numbers-font, title-size and canvas parts of
  [0007](0007-client-style-guide.md).
- **Date:** 2026-12-24

## Context

ADR 0007 adopted the client's style guide (`docs/BBEW_Website_Style_Guide.pdf`) with four
admin exceptions: weights stayed 400/500, Poppins stayed for KPI and money figures, page
titles stayed at 32px on every screen, and the guide's panel grey `#F3F3EF` became the
page canvas with white cards. The owner asked for the guide to be used strictly and,
asked about each exception in turn, chose the guide every time.

## Decision

- **Weights:** the guide's exact weights. Archivo and Fraunces load as variable fonts.
  Each type role carries its weight: `text-title` 700, `text-h3` and `text-h4` 650,
  `text-h5` and `text-label` 640, `text-h6` and `text-button` 600. Body, caption and meta
  text inherit 450 from `<body>`. Tailwind's weight scale is cleared and replaced with
  `font-normal` 450, `font-semibold` 600 (emphasis in running text, the guide's button and
  H6 weight) and `font-bold` 700, so `font-medium` no longer exists. `<b>` and `<strong>`
  use 600.
- **Fonts:** Fraunces Bold for page titles only (`h1`). Panel, group and dialog headings
  (`h2` and below) use Archivo, as the guide's H3–H6 do. Poppins and `font-numeric` are
  removed: KPI figures are Archivo H3 with `tabular-nums`.
- **Page titles:** the guide's H2 Section, fluid from 32/33 at 390px to 51/52 at 1440px.
- **Surfaces:** the guide's Background `#FFFFFF` is the page (`--bg`), including the top
  bar, bottom nav, sign-in screen and printable documents. Its Panels `#F3F3EF` are
  cards, tables, dialogs, menus and toasts (`--surface`). A new `--field` token keeps form
  fields white on panels (in dark, fields take the page colour). Hover and pressed fills
  (`surface-2`, `surface-3`) are unchanged. The dark theme keeps its values.
- **Closed `Select` box:** shows a value, like a text field, so it uses `text-body`
  (450), not the button role.

## Consequences

- Every screen looks bolder and the page reads white with grey panels. All text pairs
  were rechecked and still pass WCAG AA (see `docs/design-system.md`). Status text must
  not sit on `surface-3`.
- New code must not use `font-medium`. Tailwind no longer generates it, so a class left
  behind would silently fall back to the inherited weight.
- The heavier buttons made some header action rows wider than a phone. `PageHeader`
  actions are now capped at the container width so they wrap, and 83 grids that set
  their columns only from a breakpoint got `grid-cols-1`, as `docs/design-system.md`
  already required. All 108 routes were checked at 390px with no sideways overflow.
