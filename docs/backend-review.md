# BBEW backend review (for the admin panel)

First reviewed on 11 Dec 2026; re-reviewed on 16 Dec 2026 after backend Phases 1b–1d and
**on 17 Dec 2026 after Phase 2 (catalogue)**.
Sources: `BBEW_BACKEND_CONTEXT.md`, `README.md`, `docs/api/*.md`, ADR 0001–0005, the
response schemas and DTOs of the administration and customers modules, and a run of the
panel's own services against a local backend (45 checks, see below).

## What the backend is

- Node.js 24, Express 5, Prisma 7, PostgreSQL 18, JavaScript ES modules (no TypeScript).
- Modular monolith with hexagonal architecture (ports and adapters), one module per
  business area. Every route is declared with its OpenAPI spec; Swagger UI is at
  `/api/docs/` and the spec at `/api/docs/openapi.json`.
- Response envelope: `{ success: true, data, meta? }` or
  `{ success: false, error: { code, message, details } }`.
- Validation errors: `400 VALIDATION_ERROR` with
  `details: [{ location, path, message, code }]`, where `path` is dot-joined (`"email"`).

## What exists today

| Module   | Endpoints                                     | Status | Used by the panel |
| -------- | --------------------------------------------- | ------ | ----------------- |
| health   | `GET /health`, `GET /health/ready`            | Done   | Settings → System |
| identity | `/auth/{storefront,admin}/…`, email flows, `POST /auth/invitations/accept` | Phase 1a done | Sign-in, reset, `/accept-invitation` |
| administration | `/admin/me/access`, `/admin/permissions`, `/admin/roles…`, `/admin/staff…` | Phase 1b done | Permissions, Staff, Roles |
| customers | `/admin/customer-accounts…` (search, detail, status, Trade status, members) | Phase 1c done | Customers |
| customers | `/admin/trade-applications…` (search, review, documents, decisions) | Phase 1d done | Trade applications |
| catalogue | `/admin/catalogue/…` (products, media, relations, bulk, export, categories, brands, tags, attributes, ranges, CSV imports, failed searches), `/media/…`, storefront `/catalogue/…` | Phase 2 done | Products, Categories, Catalogue setup, Imports |

Database tables now also cover roles, permissions, user roles, customer accounts,
memberships, addresses, companies, status history and Trade applications with documents
and decisions.

Checked on 16 Dec 2026 by running the panel's live services against a backend on a test
database: sign-in, access, roles (create, update, protected and duplicate errors, delete),
staff (invite new and existing, resend, temporary grants, self-change refused, pagination),
Trade applications (list, review, document download, every decision and its rules) and
customer accounts (search by name and email, filters, detail, status and Trade status
changes, members, pagination). All 45 checks passed.

Checked on 17 Dec 2026 the same way for the catalogue: specifications, categories (depth
and cycle rules, inherited specifications), brands with logo upload and serving, tags,
ranges, products (create, validation codes, publish rules, version conflicts, delete
rules, images and documents, links, search and filters), bulk edits and status, CSV
export, and imports (template, upload, staged rows, decisions, cancel), plus the
failed-search report. The response shapes of every object the screens read were compared
with the mock's. All 61 checks passed.

### Admin-relevant auth endpoints (all under `/api/v1/auth`)

| Method & path                 | Notes                                                    |
| ----------------------------- | -------------------------------------------------------- |
| `POST /admin/login`           | Sets HTTP-only cookies, returns user + `csrfToken`       |
| `POST /admin/refresh`         | Uses the refresh cookie; rotates cookies + CSRF token    |
| `POST /admin/logout`          | Always 204                                               |
| `POST /admin/logout-all`      | Cookie + CSRF; returns `{ revokedSessions }`             |
| `GET  /admin/session`         | Returns `{ user, realm, csrfToken }`                     |
| `POST /admin/password`        | Cookie + CSRF; signs out other sessions                  |
| `POST /password-reset/request`| `{ email, realm: 'admin' }`; always 202                  |
| `POST /password-reset/confirm`| `{ token, newPassword }`; 204; signs out everywhere      |

The `/admin/token*` bearer endpoints are for non-browser clients and refuse any request
with an `Origin` header, so the admin web app never uses them.

## Findings that shape the admin panel

1. **Admin sign-in needs a role.** Only users holding an unexpired staff role can sign
   in; anyone else gets `INVALID_CREDENTIALS`. Losing the last role ends access on the
   next request (`401`). The first owner is created with `pnpm admin:create-owner` in the
   backend repo, and accepts the printed invitation on `/accept-invitation`.
2. **Some module APIs still don't exist.** Orders (Phase 5), approvals and reporting
   (Phase 7) run on mock data whose shapes are provisional ([modules.md](modules.md)).
   Customers, Trade applications, staff, roles and the catalogue are live.
3. **Browser auth is cookie-only.** Cookies are HTTP-only and host-only on the API host,
   so the admin app cannot read them and its Next.js server cannot see the session. All
   authenticated data loading happens in the browser (ADR 0002).
4. **CSRF:** every cookie-authenticated POST/PUT/PATCH/DELETE needs `X-CSRF-Token`. The
   token comes from login/refresh/session and must stay in memory. After a reload,
   `GET /admin/session` returns it again.
5. **Short admin sessions:** 10-minute access token, 12-hour absolute session, no sliding
   refresh beyond that. The client refreshes once on `401 UNAUTHENTICATED` and retries.
6. **CORS and ports:** `CORS_ALLOWED_ORIGINS` already includes `http://localhost:3001`
   and `ADMIN_URL=http://localhost:3001`, so the panel runs on port 3001.
7. **Same-site requirement:** cookies are `SameSite=Lax`, so production must keep the
   admin app and API on one parent domain (e.g. `admin.` and `api.bbew.co.uk`) as ADR 0002
   in the backend states.
8. **Password policy:** 10–128 characters, deny-list, no composition rules. Failures come
   back as `PASSWORD_POLICY_VIOLATION` with detail codes; the panel translates them.
9. **Rate limits:** 10 logins per 15 min per IP and email, 5 email actions per hour.
   `429 RATE_LIMITED` is shown as a friendly message.
10. **MFA:** not decided (backend launch blocker). Login may later return
    `401 MFA_REQUIRED` without a contract change; the panel already has copy for it but
    no MFA step UI yet.

## Business rules the UI must respect (from the backend context)

- Order, payment, fulfilment and refund statuses are separate fields. Never merge them.
- Account type, account status, trade application status and credit status are
  independent. Trade approval does not imply credit approval.
- Money is `NUMERIC` and arrives as decimal strings. The UI formats, never computes.
- Historical orders/quotes/invoices are snapshots. Do not recalculate them.
- Approval: authors must not approve their own sensitive changes (enforced server-side).
- Do not show cost or margin data; KPI formulas are not agreed yet.
- Authorization is enforced by the server; frontend checks are only for UX.

## Gaps and risks to track

| Item | Impact on the panel |
| ---- | ------------------- |
| Template role permissions | Supervisor, Sales / Account and Product / Content have **no permissions** until BBEW decides; staff holding only those can sign in but see nothing. An owner can set them on the Roles screen. |
| Credit decisions | `creditStatus` is shown, but there is no API to change it yet |
| Staff profile and disabling | The API has no endpoints to edit a staff user's name or disable them; the Staff screen offers roles only |
| Admin MFA method | Login flow needs an MFA step once chosen |
| Email provider | Password reset emails are only logged in dev |
| List pagination format | Settled for live modules: `meta: { limit, nextCursor }`, `limit` 1–100 (default 25). No totals, so columns and lists show what is loaded and fetch the rest as later pages are opened |
| **Summary endpoints** | Every screen has a KPI row (ADR 0010). Built for all but 15 cards: see [KPI summary endpoints](#kpi-summary-endpoints) |
| Module contracts | Mock shapes must be reconciled with real OpenAPI schemas as modules ship |
| Download file names | CORS exposes no response headers, so the panel can't read `Content-Disposition` and names CSV downloads itself. Exposing it (`Access-Control-Expose-Headers`) would let the server's names through |
| Media URLs are relative | Catalogue responses give `/api/v1/media/…` paths (default `MEDIA_PUBLIC_BASE_URL`); the panel prefixes the API host. With S3 or a CDN they become absolute and pass through unchanged |
| Catalogue has no prices, stock or variants | The client review (ADR 0016) shows stock and price on the product list. Requested on each `GET /admin/catalogue/products` row: `stock: { onHand, status }` and the retail `priceIncVat`. The details page would also use VAT-inclusive prices and the pack size on `GET /admin/pricing/products/:id`. Today they would take one stock and one pricing call per product, so live mode hides the two columns; mock mode shows samples |
| Image sizes | Images are stored as uploaded (no thumbnails yet), so list thumbnails load full images |

## Found while building the mock screens (Dec 2026)

All of these screens run on mock data now (`docs/build-plan.md`); they need the backend
items below before they can go live. The mock services in `src/lib/services/*` show the
shapes the screens expect; reconcile them with Swagger when each API lands.

| Module | Needed from the backend |
| ------ | ----------------------- |
| Customers (28, 38) | Admin create and edit for Retail and Trade accounts (owner name, phone, company details, internal notes; the owner sets a password from an email), and a CSV export of the filtered list. Live mode currently says "not available". |
| Customer 360 (26, 36) | Live mode reads order and quote counts and recent orders. Still needed: spend, average order, outstanding and overdue balance (invoices), open returns and tickets — ideally one summary per account. |
| Customers list (client admin review, 26 Dec 2026) | On each `GET /admin/customer-accounts` row: an account number (searchable with `q`), the number of orders and total spend inc VAT, both without cancelled orders. Also counts by account type and status for the tabs. |
| Pricing (27, 37) | Live (ADR 0011). Needed: a list of accounts with personal pricing (own list, group or agreed prices) for design 27, which says "not available" live; summary counts (accounts with pricing, agreed prices, quantity breaks, coupons); VAT-inclusive list prices, or the VAT rate, on price list rows; names on promotion targets. |
| Support (175–224) | Whole module: tickets, SLA, agents, categories, templates, settings, feedback, notifications. SLA should be counted in UK business hours; the mock counts wall-clock minutes. |
| Blogs and news (115–119) | Whole module, including revisions, approval (no self-approval), scheduling, featured slots, 301 redirects on slug changes and publication failures. |
| CMS (108–114) | Whole module: homepage sections, banners, static pages, contact details, header and footer menus, policies with versions. |
| Governance (86, 88–93) | Access requests, temporary grants (the admin API's role grants already accept `expiresAt`), approval rules, the audit log, sessions and security alerts. MFA status per staff user is not in the API. |
| Settings (143–152) | Store, business, product, category, VAT and delivery, and notification settings. Document headers (invoices, credit notes) should read company details from here rather than from frontend constants. Delivery zones must agree with the delivery charges orders use. |
| Inventory (125–131) | Live (ADR 0011). Needed: stock alert records with acknowledgement (alerts are derived from stock status now), category, brand and main image on stock rows (the category chart is empty live), an expected date for incoming stock, adjustment counts for the overview, reserved and quarantine buckets, and whether adjustments above a threshold need approval. |
| Revenue (136–142) | Reporting endpoints; the mock series are samples. |
| Dashboard "Trading overview" (client admin review, 26 Dec 2026) | A reporting endpoint for today (by hour), 7 days and 30 days (by day), oldest first. Per point: revenue inc VAT (decimal string), orders, new customer accounts and total customer accounts. Per period: total revenue, orders, average order value and new customers. Also the headline totals, orders this week and orders awaiting dispatch. The dashboard reads `dashboardService.trading()`, `overview()` and `queues()`; all are still mock. **Update, 26 Dec 2026:** the backend now documents `GET /admin/dashboard` and `/admin/reports/:name` (its `docs/api/reports.md`). They cover sales per day (ex VAT) and most queue counts, and the panel is not wired to them yet. Still missing: figures inc VAT, today by hour, and customers per day. |
| Payments, refunds (120–124, 165–166, 170–174) | Live (ADR 0015). Needed: customer name and invoice reference on payment and refund rows (the panel looks them up from orders and invoices); search on payments and a "refunded" filter; a grand total beside the per-provider reconciliation totals; a refund reference number; the exact amount of a partial refund before it is sent; approval and custom amounts if BBEW wants them (open questions 34, 35); staff verification of payments. |
| Invoices and credit notes (153–156, 167–169) | Live (ADR 0015). Needed: BBEW's company details in the backend settings (they print "[not set]" now) and bank details for footers; value totals for the KPI cards; a chosen recipient and message when emailing again; manual invoices and credit notes if BBEW wants them (open question 36). |
| Orders (39–50, 172–173) | Live (ADR 0011). Value totals, carrier and tracking number were added on 28 Dec 2026. Needed: a parcel count (it goes into the note now), staff order create and line edits (47, 48), guest checkout and guest orders, the invoice number on list rows. |
| Quotes (94–101, 157–160) | Live (ADR 0011). Needed: drafts, line discounts as a percentage, discount approval, resending the quote email, staff conversion to an order, an endpoint to extend validity without a new version, and quote value totals. |
| Baskets (102–107) | Live list of abandoned baskets (ADR 0011). Needed: basket value and lines in the report, a basket detail for staff, recovery emails, active and converted baskets, guest baskets. |
| Product data (workbook, 20 Dec 2026) | Gap list against the client's product workbook: heading aliases for the wide template, GTIN, packaging and dimensions, multi-value and range specifications, unknown / not-applicable states, value provenance, variant and customer-visible flags, supplier sources, compliance evidence, backorders, hide price, video and URL images. Details in [product-data-dictionary.md](product-data-dictionary.md) and `BBEW-Backend/docs/product-data-dictionary.md`. |
| Dynamic specifications (ADR 0012) | (1) `DELETE /admin/catalogue/attributes/:id?force=true` that removes the category rules and product values in one transaction (the admin can only remove category rules today, so in-use specifications are blocked). (2) Accept bare specification codes as import headings, and `N/A` as a clear keyword, so files don't need the admin's rewrite. (3) Reject or report two headings that map to the same field per column, not the whole file. (4) Optional: read .xlsx on the server. (5) Optional: column order for the template (a `sortOrder` on attributes). |
| Change list (ADR 0017): customers and orders | Dormant flag from each account's own order rhythm (average gap + 15%); one status change for several accounts; line edits for staff-created orders. The dormant count was added on 28 Dec 2026; the dormant filter on the list was not. |
| Change list: catalogue | Tag colour, sponsored flag, product discount, VAT on/off, sub-products limited to one category, and sales figures per product and category (revenue, units, Trade / Retail amounts, returns). |
| Change list: staff and approvals | Create a staff account with a password, set another person's password, and refuse both to anyone but the Owner. Stop staff resetting their own password by email if only the Owner may change it. Permissions `approvals:VIEW` and `approvals:APPROVE`; refuse sub-admins who set roles, approvals or staff permissions; approve or reject several requests at once. |
| Change list: marketing | `/admin/marketing` has subscribers and campaigns, but a campaign can't target chosen accounts, and publishing news doesn't email subscribers. |
| Change list: other | Issue several draft invoices at once, revenue by category and product, delete a custom price list, and collection store address and opening hours. |

## KPI summary endpoints

Built in BBEW-Backend on 28 Dec 2026 with the owner's approval (its ADR 0012,
`docs/decisions/0012-admin-summaries.md`). Of the 69 cards that had no data, 53 are now filled,
15 are waiting for a decision and one was removed (Click & Collect: Awaiting customer).

`GET /api/v1/admin/summaries/:name` returns the figures of one screen. The names are
`customers`, `trade-applications`, `products`, `categories`, `tags`, `imports`, `orders`,
`quotes`, `baskets`, `invoices`, `credit-notes`, `inventory`, `pricing` and `my-sessions`. Each
needs only that screen's own `VIEW` permission. Counts are integers and money is a decimal
string. The panel reads them with `summaryOf(name)` in `src/lib/services/reports.js`; without
permission the card shows "—".

Basket values go through the price engine, so they are cached for five minutes.

**Features added for eight of the cards**

| Cards | Feature |
| --- | --- |
| Catalogue capacity | `CATALOGUE_LISTING_LIMIT` (default 10,000). Shown, not enforced. |
| Categories: Draft, Archived, Featured | `hiddenReason` (`DRAFT` or `ARCHIVED`) on a hidden category, and `isFeatured`. |
| Tracking missing | `carrier` and `trackingNumber` on dispatch, or later with `PUT /admin/orders/:id/tracking`. |
| Baskets: Recovered, Recovered value | The first basket order by the same customer within 7 days of a basket reminder. |
| Overdue incoming | `expectedOn` for each product on `PUT /admin/inventory/incoming`. |

### Waiting for a decision (15 cards)

These show "—" with "Not available yet" in live mode. See open question 45.

| Cards | Missing in the backend |
| --- | --- |
| Guest orders, Guest baskets | Guest checkout. |
| Quotations: Drafts saved, Awaiting approval | Quote drafts and quote approval (question 25). |
| Invoices: Outstanding, Overdue | Invoices before payment, on credit terms (question 36). |
| Credit notes: Applied to balance | An account balance. |
| Payments: UK BACS settled, Pending verification | Bank transfer payments and staff verification (question 36). |
| Refunds: To approve, Approved, Rejected | A refund approval step (question 34). |
| Staff and My account: MFA | Multi-factor sign-in. |
| Roles: Pending access requests | Access requests. |
