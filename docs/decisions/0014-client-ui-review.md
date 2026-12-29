# 0014: Client UI review (24 December 2026)

- **Status:** Partly superseded by [0016](0016-client-admin-review.md). Accepted. The owner chose the background, figure size, blue accents (skipped)
  and the combined chart. The rest follows the client's points as written; Claude's own
  choices are marked *(provisional)*.
- **Date:** 2026-12-24

## Context

The client sent UI/UX action points: global typography, dashboard refinements, colour and
branding, customer management, order management and overall consistency. It came on the
same day the style guide was applied strictly ([0013](0013-style-guide-applied-strictly.md)).

## Decision

**Typography**

- Highlighted figures are Archivo 700 at 28 → 36px (`text-figure`, the owner's choice).
  KPI card values use `text-kpi`, the same weight at 16% of the card's width (22 → 36px),
  so every card in a row shares one size and long money values never overflow a
  six-across row *(provisional)*. Grand totals in money summaries use H4 (650).
- The client's "primary font" is Archivo, already used everywhere but page titles
  (0013).

**Dashboard**

- *Revenue and customers* card: Total revenue and Total customers are two clickable
  figures above one 30-day column chart. The selected figure is filled yellow, so Total
  revenue is highlighted when the page opens. It replaces those two KPI cards.
- The other six KPIs sit beside it, two across, from `xl` (three across from `sm` below).
  This uses the space better and keeps the cards small.
- "Welcome back," uses the guide's H1 Product page size (`text-display`, 41 → 67px); the
  name is smaller (`text-title`) and muted.
- The top-bar search is 48px tall with body-size text, up to `max-w-lg` from `xl`.
- Queue counts ("Changes awaiting approval" and the others) are figures in a yellow pill
  when work is waiting. An empty queue stays grey.

**Colour and branding**

- The owner read "maintain the oak background" as keeping today's white page; the black
  sidebar stays.
- Blue accents: skipped for now (open question 33).
- Logo: waiting for the client's PNG file (open question 32).

**Customers**

- Account-type tabs (All accounts, Trade, Retail) get icons.
- Account-status tabs carry status colours: a dot and a tinted count, green for Active,
  amber for Pending, red for Suspended and grey for Closed. These are the same tones as the
  status badges. The dot shows in live mode too, where the API has no counts.
- The list and card layouts are unchanged.

**Orders**

- The current stage of the order lifecycle (and of every `Timeline`) is a 32px yellow
  marker with a pulsing, expanding ring, a bolder label and a "Current" tag. The animation
  is off when reduced motion is set.

## Consequences

- The dashboard needs a reporting endpoint for daily revenue and new customers
  ([backend-review.md](../backend-review.md)); until then the card runs on mock data and
  shows "Not available yet" in live mode.
- Every screen with a KPI row and every timeline picks up the new figure and stage
  styles; existing card designs, spacing and transitions are kept.
