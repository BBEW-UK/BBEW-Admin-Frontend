# 0010: KPI rows on every screen

- **Status:** Accepted (scope and live-mode behaviour chosen by the project owner)
- **Date:** 2026-12-18

## Context

The Stitch designs open almost every screen with a row of KPI cards (figure, caption,
some cards tinted yellow or black, most linking to a filtered list). The panel only had
KPIs on the dashboard. The owner asked for them on every page, as in the designs.

The backend has **no count or summary endpoints**. Categories, brands, tags,
specifications, restricted ranges and roles come back as whole lists, and the staff list
is small. Products, customer accounts, Trade applications and imports are paged with no
totals. Many design cards also describe features the API doesn't have yet (customer
discounts, dormant accounts, staff MFA, stock, variants, quotations, baskets).

## Decision

- **Every design card is built** (owner's choice), including cards for features the API
  lacks. In mock mode they show deterministic sample figures; in live mode they show "—"
  with "Not available yet".
- **Paged screens** (Products, Customers, Trade applications, Imports): in live mode
  `summary()` returns `null`. The cards show "—" and one note says the totals need a
  summary endpoint (owner's choice over paging through every record or counting only
  what is loaded). The request is in `docs/backend-review.md`.
- **Whole-list screens** (Categories, Catalogue setup tabs, Roles) count the lists they
  already load, so the figures update straight after an edit. Staff counts come from
  `staffService.summary()`, which reads every page in live mode (at most 20 pages of 100).
- **Mock-only modules** (Dashboard, Orders, Approvals) get their figures from the mock
  service; in live mode the service throws `ApiNotAvailableError` and the cards show
  "Not available yet".
- One component, `KpiGrid` / `KpiCard` (`components/ui/KpiCards.js`), renders them all.
  Its card colours were replaced by `default` and `highlight` in
  [0016](0016-client-admin-review.md).
  Money totals are worked out in services (standing in for the backend) and arrive as
  decimal strings; the UI only formats them. Percentages of counts are worked out in the
  UI.
- Long rows (Orders 12, Categories 12, Products 11) show the first four cards and a
  "Show all N figures" toggle, like the designs' collapsible metrics.
- Where a card matches a list filter, it applies it (Customers status, Orders tab,
  Products status, Imports "In review"); selecting it again clears it.
- **Mapped labels:** the API has no "Under review" Trade application state, so that card
  shows "More information" (`MORE_INFORMATION_REQUIRED`). Screens without a design
  (Brands, Specifications, Restricted ranges, Searches with no results) got six or four
  cards built only from their API fields.
- The Dashboard keeps its period panel (Today / 7 days / 30 days) under the design's
  eight overview cards.

## Consequences

- When the backend adds summary endpoints, each service's live `summary()` changes and
  nothing else does.
- Sample figures in mock mode are not real; they show the layout. Open question 19 lists
  the cards that need a backend feature first.
