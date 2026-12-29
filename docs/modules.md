# Screens and modules

Each admin screen maps to one backend module. Screens marked ✅ use the real API, and
their mock data has the same shapes. The fields of the 🧪 screens are **provisional**:
those backend modules don't exist yet, so their shapes come from `BBEW_BACKEND_CONTEXT.md`
and the mock data in `src/lib/mock/data.js`. Update this file when a module is wired to
the real API (see [api-integration.md](api-integration.md)).

Legend: ✅ real API · 🧪 mock only

**KPI rows.** Every screen opens with the KPI cards from its Stitch design
(`components/ui/KpiCards.js`, ADR 0010). Figures come from each service's `summary()`
(Orders, Approvals, Products, Imports, Customers, Trade applications, Staff),
`dashboardService.overview()`, `securityService.overview()`, or are counted from the
whole lists a screen already loads (Categories, Catalogue setup, Roles), plus
`taxonomyService.categoryExtras()` / `tagExtras()` for figures the API lacks. In live mode
`lib/services/reports.js` reads them from `/admin/summaries/:name`; the 15 cards whose feature
is not built show "Not available yet" ([list](backend-review.md#kpi-summary-endpoints)).

## Sign-in, password reset, settings ✅

| Route | View | Notes |
| ----- | ---- | ----- |
| `/login` | `features/auth/LoginView.js` | Supports `?next=` (same-app paths only). Shakes on error. |
| `/forgot-password` | `features/auth/ForgotPasswordView.js` | Always shows the same neutral confirmation, so it can't be used to check which emails have accounts. |
| `/reset-password?token=` | `features/auth/ResetPasswordView.js` | Removes the token from the URL after reading it. |
| `/accept-invitation?token=` | `features/auth/AcceptInvitationView.js` | Link in the staff invitation email (valid 72 h, single use). Sets the first password, then sends the person to sign in. Removes the token from the URL. |
| `/settings` | `features/settings/SettingsView.js` | Profile (read only) and "Your access" (roles, permission count), Security (change password, sign out everywhere), System (API mode, base URL, session expiry, health check). |

The session user is `{ id, email, firstName, lastName, emailVerified, createdAt }` from
`GET /auth/admin/session`. Access is `{ userId, isOwner, roles, permissions }` from
`GET /admin/me/access`, loaded before the panel shows. `useAuth().can('staff:VIEW')`
reads it; owners can do everything. Menus, pages (`<AdminPage permission>`) and buttons
use it. That is UX only: the API checks every request.

## Dashboard 🧪 (backend Phase 7: reporting)

`features/dashboard/DashboardView.js`, `services/dashboard.js`

- Layout from the client's admin review (ADR 0016): four headline cards, four compact
  cards, Trading overview beside Needs attention, then Recent orders.
- `overview()`: the cards' figures, `asOf` (the date in the header) and `customersTrend`
  (the small line). Changes against the previous period, quotations and baskets are sample
  figures.
- `trading('today' | 'week' | 'month')` (`TradingOverview.js`): `unit` (`hour` or `day`),
  `points` (`at`, `revenueIncVat`, `orders`, `customers` as a running total,
  `newCustomers`) and the period's totals. The chart shows revenue, customers or orders;
  the Total revenue and Total customers cards choose the series too, and scroll to the
  chart on phones.
- `queues()`: `pendingTradeApplications`, `ordersToDispatch` and `lowStockProducts` link to
  their screens; `pendingApprovals` is the number on "Review queue".
- Recent orders: the latest 6 from the orders service, live where orders are live.
- In mock mode every trading figure comes from one daily series (`dashboardSeries`), so
  cards, chart and totals agree. They are the review's example figures and do not match the
  sample Customers and Orders screens.

There are no margin figures, by design: the dashboard may be shown to roles that must not
see cost data.

## Products ✅ (backend Phase 2: catalogue)

`features/products/ProductsView.js`, `ProductEditor.js`, `BulkDialog.js`,
`SpecificationFields.js`, `ProductMedia.js`, `ProductLinks.js`; `services/catalogue.js`
(`productsService`). Permission to open: `catalogue:VIEW`. Backend reference:
BBEW-Backend `docs/api/catalogue.md`, ADR 0006.

The catalogue has **no prices, trade prices, stock or variants** (they come with the
pricing and inventory phases). The client review (ADR 0016) shows stock and price on the
list: mock mode has samples (`productSamples`, shared with Inventory), live mode hides the columns
(`PRODUCT_LIST_FEATURES`). The Dashboard's low-stock card is still mocked.

List (`GET /admin/catalogue/products`, newest first, numbered pages of 10):

| Field | Notes |
| ----- | ----- |
| `id`, `sku`, `name`, `slug`, `mainImageUrl` | `mainImageUrl` is made absolute against the API host |
| `status` | `DRAFT` \| `PUBLISHED` \| `ARCHIVED` |
| `visibility` | `PUBLIC`, `TRADE_ONLY` (everyone sees, Trade buys), `TRADE_HIDDEN` (only Trade sees), `RESTRICTED` (only accounts in a range) |
| `brand`, `primaryCategory` | `{ id, name, slug }` or null |
| `sellingUnit`, `publishedAt`, `updatedAt` | |

- Search (`q`, debounced), status tabs, and filters for visibility, category, brand and
  tag. No sorting (the API has none).
- **Select** rows for bulk actions (up to 500): publish, unpublish, archive
  (`catalogue:PUBLISH`), and set visibility, set brand, add/remove tags or categories
  (`catalogue:EDIT`). Products that fail stay selected and are listed with the reason.
- **Export CSV** (`catalogue:EXPORT`) downloads every product, or one status, in the
  import format.
- **Delete** (`catalogue:DELETE`) is offered only for drafts that were never published;
  it uses the undo toast. Published products are archived instead.

Details: `/products/view?id=…` (`ProductDetail.js`, ADR 0016), opened from the list. Prices
need `pricing:VIEW` (`GET /admin/pricing/products/:id`) and stock needs `inventory:VIEW`
(`GET /admin/inventory/stock/:id`); without them the card is left out.

Editor: `/products/new` and `/products/edit?id=…`, a full page with numbered sections
(design 70): basics, description, categories, specifications, visibility, ordering
(selling unit, VAT, min / increment / max quantity), tags and keywords, SEO, then
images, documents and linked products once the product exists.

- **Save** sends only changed fields with `expectedVersion`. If someone else saved in
  the meantime the API answers `PRODUCT_VERSION_CONFLICT` and the editor offers to
  reload. Image, document and link changes are saved straight away (they bump the
  version by one, which the editor follows).
- **Specifications** come from the product's categories and their parents
  (`GET /categories/:id` gives `attributes` and `inheritedAttributes`). Values for
  specifications that no longer apply are shown so they can be cleared.
- **Publish** (`catalogue:PUBLISH`) needs a primary category and every required
  specification; `publishProblems` lists what is missing and the editor shows it beside
  the button.
- Images (up to 20, JPEG/PNG/WebP, 5 MB each): reorder, alt text, remove with undo. The
  first image is the main one. Documents (up to 20 PDFs, 20 MB each): title and kind (data sheet,
  manual, certificate…).
- Linked products (up to 50): accessory, alternative, related, replacement, in order.
- Unsaved edits trigger the browser's "leave page?" warning.

## Categories ✅ (backend Phase 2)

`features/categories/CategoriesView.js`, `CategoryDialog.js`, `CategorySpecsDialog.js`.
Permission to open: `catalogue:VIEW`; changes need `catalogue:EDIT`.

- A collapsible tree, at most **three levels**. Each category shows its product and
  subcategory counts; hidden ones (`isActive: false`) are marked.
- Add (top level or subcategory), edit (name, slug, parent, description, order, shown on
  the storefront, SEO) and delete. A category with subcategories or products can't be
  deleted (`IN_USE`); delete uses the undo toast.
- **Specifications** per category: which specifications its products have, which are
  required to publish and which are storefront filters (not for text). Subcategories
  inherit them; inherited ones are shown read-only.

## Catalogue setup ✅ (backend Phase 2)

`features/catalogue-setup/` with tabs **Brands**, **Tags** and **Specifications**. Permission to open: `catalogue:VIEW`; changes need `catalogue:EDIT`.

- Brands: name, slug, website, description, shown or hidden, and a logo (5 MB; upload or
  remove). Tags: add inline, rename, delete, and a colour
  customers see (mock only).
- Specifications ("attributes" in the API) are the product spreadsheet's dynamic columns
  (ADR 0012): code (fixed once created; the spreadsheet column header), name, type
  (text, number, yes/no, option), unit and options. The type can't change once products
  use it (`ATTRIBUTE_TYPE_LOCKED`). A blank value is N/A in the admin and hidden on the
  storefront. `/catalogue-setup?tab=specifications` opens this tab.
- Deleting a specification opens a dialog with its usage; when in use, the admin types
  its name. It is taken off its categories and deleted; in live mode one with product
  values is refused until the backend can delete values (see ADR 0012).
- A brand still in use can't be deleted (`IN_USE`). Deleting a tag removes it
  from its products. These deletes use the undo toast.

## Imports ✅ (backend Phase 2)

`features/imports/ImportsView.js` (tabs **Spreadsheet imports** and **Searches with no
results**) and `ImportReview.js` at `/imports/review?id=…`. Permission to open:
`catalogue:VIEW`.

- Upload (`catalogue_imports:SUBMIT`): an .xlsx workbook or a UTF-8 CSV (sent as CSV up
  to 10 MB and 20,000 rows), in the template's format (or an export). Templates come as
  Excel or CSV, with specification columns headed by code. The browser finds the header
  row, matches headings by column name, alias, code or specification name, turns `N/A`
  cells into clears, drops unrecognised columns and stops on duplicate columns
  (`lib/productSpreadsheet.js`, ADR 0012). A blank cell leaves the value unchanged. Rows are matched by SKU and staged as `CREATE`,
  `UPDATE`, `UNCHANGED` or `INVALID`. **Nothing changes until rows are approved.**
- Review shows the counts, a progress bar, ignored columns, and every row with its
  before → after changes or its problems. Rows can be filtered by kind and "waiting
  only".
- Decide (`catalogue_imports:APPROVE`): approve or reject selected rows, or "approve all
  new", "approve all updates" and "reject the rest" (each confirmed first). The API
  decides 500 rows per call; the panel repeats the call until none are left. Rows that
  fail to apply (for example a product edited since the upload) are listed.
- Cancel (`catalogue_imports:SUBMIT`) rejects the rows still waiting; approved rows stay.
- **Searches with no results** (`GET /admin/catalogue/search/failed`): what shoppers
  searched for and found nothing, by count or most recent, for 7/30/90 days or all time.

## Orders, quotes, baskets, inventory and pricing ✅ (backend Phases 3–5)

`features/orders`, `features/quotations`, `features/baskets`, `features/inventory`,
`features/pricing`; services of the same names. Decisions in ADR 0011.

- **Orders:** `status` is the order status (`PLACED`, `CONFIRMED`, `COMPLETED`,
  `CANCELLED`); `fulfilmentStatus` (`PENDING`, `PROCESSING`, `DELAYED`, `DISPATCHED`,
  `READY_FOR_COLLECTION`, `DELIVERED`, `COLLECTED`, `CANCELLED`) and `paymentStatus` are
  separate. `orderActions(order)` reads the API's `actions` (confirm, cancel, next
  fulfilment steps). `orderNumber` is the API's `reference`; money fields are the API's
  decimal strings, `amountPaid`/`outstanding` are null for staff without `payments:VIEW`.
  Only a paid order can be confirmed; `refundStatus` is separate.
- **Click & Collect** (`/orders/collection`): confirmed and completed orders with
  `deliveryMethod` `COLLECTION`, by counter step. "Mark collected" asks who collected and
  saves it as the fulfilment note ("Collected by …"), which the customer can see.
- **Quotes:** `status` from the API, `effectiveStatus` adds `EXPIRED` after `validUntil`.
  `quotationActions(quote)` follows the backend's transitions. Lines are the current
  version's items, or the request items (no prices) before the first version.
- **Baskets:** the live list is the abandoned-basket report (idle 24 hours); value and
  lines are null.
- **Inventory:** stock rows carry per-warehouse quantities; movements carry `type` and the
  adjustment `reason`; alerts are stock rows with `LOW_STOCK` or `OUT_OF_STOCK`. `/inventory`
  has the stock table (`?tab=`, `?q=`) with the figures and charts; `/inventory/stock` adds a
  column per warehouse. Mock stock is one record per catalogue product (`stockOf`), so an
  adjustment also shows on Products. `reserved` is mock only (`INVENTORY_FEATURES`).
- **Pricing:** price sources `ACCOUNT_OVERRIDE`, `ACCOUNT_LIST`, `GROUP_LIST`,
  `TRADE_LIST`, `RETAIL_LIST` (and `QUOTE`); list prices are ex VAT only (`gross: null`);
  promotion targets are `{ kind, id, exclude }`.

## Payments, refunds, invoices and credit notes ✅ (backend Phase 6)

`features/payments`, `features/refunds`, `features/invoices`, `features/creditNotes`;
services of the same names. Decisions in ADR 0015.

- **Payments:** one row per attempt. `AMOUNT_MISMATCH` and `DUPLICATE` are held until
  refunded whole. Refunds show in `refundedAmount`, not in the status.
- **Refunds:** `status` from the API; `approval` is mock only (`REFUND_FEATURES`). `kind` is
  `ORDER` (lines and delivery) or `PAYMENT` (a held payment).
- **Invoices and credit notes:** snapshots; every figure is shown as given. No status in
  the API: live invoices are always paid. `INVOICE_FEATURES.manual` and
  `CREDIT_NOTE_FEATURES.manual` switch the mock-only actions.

## Customers ✅ (backend Phase 1c)

`features/customers/CustomersView.js`, `CustomerDetail.js`, `services/customers.js`.
Permission to open: `customers:VIEW`.

List (`GET /admin/customer-accounts`, newest first, numbered pages of 10):

| Field | Notes |
| ----- | ----- |
| `id`, `name`, `createdAt`, `updatedAt` | `name` is the person (Retail) or the trading name (Trade) |
| `accountType` | `RETAIL` \| `TRADE` |
| `accountStatus`, `statusChangedAt` | `ACTIVE`, `PENDING`, `SUSPENDED`, `CLOSED` |
| `tradeApplicationStatus` | `NOT_APPLIED`, `PENDING`, `MORE_INFORMATION_REQUIRED`, `APPROVED`, `REJECTED`, `SUSPENDED` |
| `creditStatus` | `NOT_REQUESTED`, `PENDING`, `APPROVED`, `REJECTED`, `SUSPENDED` |
| `company` | `{ id, legalName, tradingName, companyNumber, vatNumber }` or null |
| `memberCount` | integer |

The four statuses are independent and are always shown separately.

- The search box sends `q` (part of the name), or `memberEmail` when the text is a full
  email address; in mock mode it also finds account numbers. `?q=` starts with a search.
- Filters: account type pill tabs (All accounts / Trade / Retail), Trade application and
  credit dropdowns, and full-width account status underline tabs. Counts come from
  `typeCounts()` and `statusCounts()`; in live mode the API has no totals, so they show none.
- List or cards (`ViewToggle`): a table with 10 rows per page, or 9 cards. The status column
  shows the account status, plus the Trade application when it is open, rejected or suspended.
- `code` (account number), `orderCount` and `totalSpend` are mock only. In live mode the
  figures show "—", and the company number or joining date replaces the account number.
- There's no sorting: the API returns newest first.

Detail (`GET /admin/customer-accounts/:id`, a large dialog) adds `allowedStatusChanges`,
`members[] { userId, email, firstName, lastName, role, joinedAt }`, `addresses[]` and the 20
latest `statusHistory[] { fromStatus, toStatus, reason, changedById, changedAt }`.

| Action | Permission | Rules |
| ------ | ---------- | ----- |
| Suspend, reactivate, close | `customers:ARCHIVE` | Only the moves in `allowedStatusChanges`. A reason is required to suspend or close. Closing is final. Trade and credit status don't change. |
| Suspend or reinstate Trade access | `trade_applications:APPROVE` | Trade accounts that are `APPROVED` ↔ `SUSPENDED`. The message goes to the customer and is required to suspend. |
| Add, change role, remove member | `customers:EDIT` | Trade accounts that aren't closed. The person must have a storefront account. At least one owner must remain. Removal uses the undo toast. |

## Trade applications ✅ (backend Phase 1d)

`features/trade-applications/TradeApplicationsView.js`, `ApplicationDetail.js`,
`services/tradeApplications.js`. Permission to open: `trade_applications:VIEW`.

A drag-and-drop board with four columns: `PENDING`, `MORE_INFORMATION_REQUIRED`,
`APPROVED` and `REJECTED`. Each column is its own request
(`GET /admin/trade-applications?status=…`, oldest first, 25 per page with **Load more**).
Withdrawn applications aren't shown.

Card fields: `legalName`, `tradingName`, `companyNumber`, `vatNumber`, `documentCount`,
`submittedAt`, `decidedAt`.

- Dragging works with a mouse, with touch (press and hold for 220 ms) and with the
  keyboard (Space, then the arrow keys). Each card also has a "Move to…" menu and a
  **Review** button, so nothing depends on dragging.
- Allowed moves (from the API): approve or reject from Pending or More information
  required, and ask for more information from Pending only. Nothing goes back to
  Pending; the customer resubmits. Approved and rejected cards are locked.
- Every decision opens a confirmation with a **message to the customer** (required to
  reject or ask for more information) and an **internal note** (staff only).
- The move is shown at once and rolled back, with the error in the dialog, if the API
  refuses it.
- Without `trade_applications:APPROVE` the board is read-only.

The review panel (`GET /admin/trade-applications/:id`) shows the form, the account (type,
status, credit), who submitted it, documents (downloaded through the API with the
session, `GET …/documents/:id`) and every decision with its message, internal note and
the staff member who made it.

## Staff ✅ (backend Phase 1b)

`features/staff/StaffView.js`, `services/administration.js` (`staffService`).
Permission to open: `staff:VIEW`.

List (`GET /admin/staff`, 25 per page): `user { id, email, firstName, lastName,
emailVerified, invitationPending, disabled, createdAt }`, `isOwner` and
`roles[] { id, name, templateKey, grantedAt, expiresAt, active }`. The panel never sets an
end date (ADR 0017).

| Action | Permission | Rules |
| ------ | ---------- | ----- |
| Add staff | Owner only | Name, work email, password and at least one role. No email is sent. Mock only: the API can only invite. |
| Change password | Owner only | For anyone but yourself. Mock only. |
| Grant or remove a role | `staff:EDIT` | Not on yourself. The Owner role can't be temporary. The last owner can't be removed. Removal uses the undo toast. Picking roles needs `roles:VIEW`. |

## Roles & permissions ✅ (backend Phase 1b)

`features/roles/RolesView.js` (list, selection, unsaved drafts), `RolePanel.js` (details and
permission table); `services/administration.js` (`rolesService`).
Permission to open: `roles:VIEW`.

Role: `id`, `name`, `description`, `templateKey`, `isOwner`, `isTemplate`,
`permissions[]`, `assignedUserCount`. Permission catalogue
(`GET /admin/permissions`): `{ key, resource, action, description }`.

- **Owner** holds every permission and is read-only.
- **Templates** (Supervisor, Sales / Account, Product / Content) keep their names and
  can't be deleted. They start with no permissions until BBEW decides (open question 2),
  and the panel says so.
- **Custom roles** can be created (`roles:CREATE`), edited (`roles:EDIT`) and deleted
  (`roles:DELETE`) once nobody holds them. Deleting uses the undo toast.
- The table has a row per area and a column per action; a row's name opens the descriptions.
  Unsaved changes are kept per role until saved, cancelled or the page is reloaded.
- Ticking an action also ticks View for that
  area, and unticking View clears the area. Permissions you don't hold are disabled (the
  API refuses them with `PERMISSION_ESCALATION`).
- After a save, the signed-in user's access is re-read, in case they hold the role.

## Approval queue 🧪 (backend Phase 7: approvals)

`features/approvals/ApprovalsView.js`, `services/approvals.js`. Permission to open:
`approvals:VIEW`.

A priority-ordered queue of changes sub-admins made to prices, discounts, products and
refunds (ADR 0017). The Owner's own changes never wait here.

- Reorder by dragging the handle, or with the keyboard (focus the handle, press Space, use
  the arrow keys, then press Space again). The new order is saved with
  `approvalsService.reorder(ids)`.
- Each request expands to show a before → after diff of the changed fields.
- **Approve**, or **Reject** with a required reason, one at a time or for every ticked
  request (`decideMany`). The card animates out of the queue.

Fields: `type`, `title`, `submittedBy`, `submittedAt`, `priority`,
`changes[] { field, before, after }`.

## Added by the client change list 🧪 (ADR 0017)

| Screen | Where | Service |
| ------ | ----- | ------- |
| News: `/news`, `/news/new`, `/news/edit`, `/news/publication` | `features/blog` with `kind="news"` | `services/blog.js` |
| News subscribers: `/news/subscribers` | `features/marketing/SubscribersView.js` | `newsletterService` |
| Email campaigns: `/campaigns`, `/campaigns/new` (`?accounts=id,id`), `/campaigns/view?id=` | `features/marketing` | `campaignsService` |
| Collection stores: `/settings/collection-stores` | `features/settings/CollectionStores.js` | mock store |
| Customer page preview: `/products/preview?id=` | `features/products` | products services |
| Trending products and categories | dashboard, products and categories | product analytics |
| Revenue by category and product | `/revenue` | `revenueService.breakdown()` |

## UI kit (development only)

`/ui-kit` demonstrates every interaction pattern in isolation and is the quickest place to
review the animations. Hide it from navigation before going to production (`nav.js`).
