# 0007: Client style guide for colours and fonts

- **Status:** Accepted (requested by the project owner); weights, numbers font, title size
  and canvas superseded by [0013](0013-style-guide-applied-strictly.md)
- **Date:** 2026-12-16

## Context

The client's designer supplied `docs/BBEW_Website_Style_Guide.pdf`. It defines the
palette and type for the customer website: Fraunces Bold titles, Archivo for text and
controls, `#191A18` text, `#5D605A` captions, `#FFCE20` yellow (`#FFDB54` on hover),
`#F3F3EF` panels, `#FBF3E4` warm panels, `#E3E4DD` dividers and a `#375FC1` focus ring.
The admin had been using the Stitch palette (`#FFD600`, Inter).

## Decision

- **Colours:** the guide's colours become the light-theme tokens. `#F3F3EF` is the app
  canvas, with white cards. `surface-2` and `surface-3` sit one warm step darker
  (`#EBECE6`, `#E2E3DC`) so hover fills stay visible on the canvas. The dark theme is
  derived from them and contrast-checked (see `docs/design-system.md`).
- **Fonts:** Archivo replaces Inter for UI text and buttons. Fraunces stays for titles.
  The owner chose to keep Poppins for KPI values and money summaries.
- **Weights stay 400 and 500.** The guide targets the customer site; the owner chose to
  keep the admin's current weights.
- **Sizes:** the guide's marketing headings (51–94px) are not used. Page titles are
  24px on phones and 32px from `lg`. Body text (16/23), captions (16/21), form labels
  (17/24) and buttons (16/20) follow the guide through `text-*` tokens. Dense lists and
  tables keep their 13–14px text. Buttons and the closed dropdown box were later reduced
  to 15/20 at the owner's request (17 Dec 2026).
- **Focus:** keyboard outlines and text-field focus use the guide's blue instead of
  black and yellow.

## Consequences

- The Stitch designs remain the layout reference; their colours and fonts are superseded
  where they differ from the guide.
- Screens built with the old `text-sm` labels or titles outside the shared components
  may need moving to the new tokens as they are touched.
