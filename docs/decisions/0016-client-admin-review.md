# 0016: Client admin review: oak page, blue accents, Fraunces figures

- **Status:** Accepted by the project owner on 2026-12-26. Supersedes the weights, fonts,
  title sizes and surfaces of [0013](0013-style-guide-applied-strictly.md), and the
  background, logo, blue-accent and figure-font points of [0014](0014-client-ui-review.md).
- **Date:** 2026-12-26

## Context

The client sent a visual review of the whole admin panel, `docs/BBEW_Admin_Review.pdf`: 12
screens, a colour and type page and an interaction page. The client approved the proposed
layouts too. The work is done in steps; the status table is at the end.

## Decision

**Confirmed by the owner**

- The page is oak `#F4F3ED`; cards and the top bar are white.
- Blue `#375FC1` is for links, charts, focus and checkboxes; pale blue `#EAF0FF` for selected
  information. Status colours are the review's, and every status badge has a dot.
- Fraunces Bold for page titles, section headings (`h2`), figures and money. Archivo at 450
  and 650 only for everything else.
- The "Mock data" strip stays (the review shows a small "Demo data" label instead).
- Roles & permissions: a table that scrolls sideways when its columns do not fit, with the
  permission name column fixed in place.
- Every change must work on phones first.
- Status filters are full-width underline tabs everywhere, with a coloured dot and tinted count. The
  black status chips in the review's Customers screens were tried and rejected.

**Chosen while building** *(provisional)*

- Nothing goes below 14px, although the review allows 13px.
- No gradient under the revenue line: a flat tint, because the project bans gradients.
- The logo is an inline SVG whose shapes come from the review PDF, because the supplied PNG
  wordmarks (`public/logo`) have solid backgrounds. It is yellow and light on dark, and
  black on white.
- The top-bar search keeps its "Go to a page…" text: it finds pages, not orders or products.
- The bell opens the support notifications, the only notifications the panel has.
- Order, payment and fulfilment statuses stay separate, and menus, statuses and filters the
  review does not show are kept.
- Lists show 10 rows per page with page numbers ("Page 1 of 8" and arrows on phones). The
  live API gives no totals, so its lists can only number the pages loaded so far.
- "Load more" stays on the import review and the Trade applications board, which are work
  queues rather than lists.
- "Select all" covers the rows on the page; a selection can span pages.
- Dashboard: the date in the header is a label, not a date picker, because reporting has no
  past dates to show. The review leaves out the trade and retail share, quotation win rate,
  basket split and product capacity, so they are gone; the approval count moved onto
  "Review queue".
- Customers: the owner kept the page as it was, with its six KPI cards and the detail dialog,
  and took only the list/cards switch, the table with initials, orders and spend, and the
  one-line search and filters. The review's summary panel under the list was built and
  rejected.
- Order detail: "Order progress" is a horizontal bar above the figures on every screen size;
  phones show every marker in one row, with only the current stage and the next one named
  below. The other panels stay as they were; on phones, ordered products are a list.
- Orders list: the layout, figures and tabs stay. The table leads with order, customer, date,
  the three statuses and the total; the rest scrolls. Phone cards show the essentials.
- Products list: same layout, with status, stock and price columns on desktop and the same
  facts under the name on phones. Search and filters share one line on wide screens. Only
  never-published drafts can be deleted (API rule), so only they show the bin. Stock and
  price are sample data; live mode hides them until the product list returns them.
- Product details (`/products/view`): a new read-only page between the list and the edit
  form, with photo and facts, pricing and stock. No Preview button until the storefront has
  product pages. Live prices are ex VAT (the API stores them so) and Incoming replaces
  Reserved, because the API reserves nothing.
- Modals scroll without a visible scrollbar.

## Status

| Step | Part | State |
| ---- | ---- | ----- |
| 1 | Colours and type | Done 2026-12-26 |
| 2 | Logo, sidebar, top bar | Done 2026-12-26 |
| 3 | Shared components (KPI cards, tabs, page numbers, charts) | Done 2026-12-26 |
| 4 | Dashboard | Done 2026-12-26 |
| 5 | Customers | Done 2026-12-26 (list and cards only, see above) |
| 6 | Orders list | Done 2026-12-26 |
| 7 | Order detail | Progress bar done 2026-12-26 (see above) |
| 8 | Products list | Done 2026-12-26 |
| 9 | Product detail | Done 2026-12-26 |
| 10 | Inventory | Done 2026-12-26 (cards, charts and movements kept, see below) |
| 11 | Roles & permissions | Done 2026-12-26 (six cards kept, see below) |

**Inventory (step 10).** The overview keeps its cards, charts and recent movements, and gains the
review's stock table under the cards, with the most urgent products first. The first four
cards are the review's and filter the table. The per-warehouse table stays at
`/inventory/stock`. "Healthy" became "In stock", as on Products. Reserved and Available are
mock only, because the API reserves nothing: live mode shows Incoming instead.

**Roles & permissions (step 11).** The role list sits beside the chosen role's permission
table, which replaces the role cards and the editor dialog. The table has a column for each
of the API's 9 actions (the review shows 4); a dash means the API has no such permission.
The name column is pinned sideways and the action names are pinned on top, so the table
scrolls in its own box. The six cards stay. "Read only" is an ordinary custom role in the
API, so only Owner is locked.
