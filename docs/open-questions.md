# Open questions

Decisions that need an owner before the related work can be finished. Each one names the
provisional behaviour already in the code.

## Questions for the client: 15 figures waiting for a decision

*Added 28 Dec 2026.* Fifteen summary cards in the admin panel can't show real figures yet,
because each one depends on a feature BBEW has not decided on. Until then they show "Not
available yet". Write each answer on the **Answer** line.

### 1. Guest checkout

Cards: Guest orders, Guest baskets.

- Should people be able to order without creating an account?
- If yes, is it for Retail prices only?

**Answer:**

### 2. Quotations: drafts and approval

Cards: Drafts saved, Awaiting approval.

- Should staff be able to save an unfinished quotation and send it later?
- Should a large discount need approval before the quotation is sent? If yes, above what
  discount (for example 10%), and who approves it?

**Answer:**

### 3. Refund approval

Cards: To approve, Approved, Rejected.

Today, any staff member with refund permission can pay a refund straight away.

- Should someone approve a refund before it is paid?
- If yes, who approves, and is it for every refund or only above an amount (for example £100)?
- Can the person who asked for the refund approve it themselves?

**Answer:**

### 4. Trade customers paying later

Cards: Outstanding invoices, Overdue invoices, Credit applied to balance.

Today every order is paid online when it is placed.

- Can approved Trade customers order now and pay later?
- If yes, how many days do they have to pay (for example 30)?
- Does each customer have a credit limit, and who sets it?
- What happens when an invoice is overdue: a reminder only, or are new orders stopped?
- Can a credit note be kept on the customer's account and used on a later order, instead of
  being refunded to their card?

**Answer:**

### 5. Bank transfer (BACS)

Cards: UK BACS settled, Pending verification.

- Will BBEW accept payment by bank transfer? If yes, from Trade customers only or everyone?
- Who checks that the money has arrived and marks it as paid?
- Are goods held until then?

**Answer:**

### 6. Extra sign-in security for staff

Cards: MFA on the Staff page, Multi-factor authentication on My account.

This means entering a code as well as a password when signing in.

- Should staff use it? If yes, is it required for everyone, or only for some roles?
- Should the code come from an authenticator app (recommended, more secure) or by email?

**Answer:**

### 7. Access requests

Card: Pending access requests.

Temporary access was removed from the panel at BBEW's request.

- Should staff still be able to ask for extra permissions in the panel? If not, this card and
  the access request pages can be removed.

**Answer:**

## All open questions

| # | Question | Owner | Provisional behaviour |
| - | -------- | ----- | --------------------- |
| 1 | ~~Logo.~~ **Answered 26 Dec 2026:** files are in `public/logo`; see ADR 0016. | — | Vector logo in `Brand.js`. |
| 2 | **What may each template role do?** Roles and permissions exist (backend Phase 1b), but Supervisor, Sales / Account and Product / Content have no permissions until BBEW decides. | BBEW | Menus, pages and buttons follow `GET /admin/me/access`. An owner can set template permissions on the Roles screen meanwhile; those cards warn that they're empty. |
| 3 | **MFA for admins.** Is MFA required at launch, and which method? | Backend + BBEW | `MFA_REQUIRED` shows a message; there is no screen for the second step yet. |
| 4 | ~~Are approved and rejected trade applications final?~~ **Answered by the backend (ADR 0005):** decided applications are closed; a rejected business may apply again with a new application; Trade access is suspended or reinstated on the account instead. | — | Approved and Rejected cards are locked; Trade access is changed from the customer's detail. |
| 5 | ~~Which trade decisions need a reason?~~ **Answered by the backend:** a message to the customer is required to reject, to ask for more information and to suspend Trade access; an internal note is always optional. | — | The decision dialog follows this. |
| 6 | ~~Product delete or archive?~~ **Answered by the backend (ADR 0006):** only drafts that were never published can be deleted; anything else is archived. | — | Delete appears only on such drafts; the list and editor offer Archive otherwise. |
| 7 | **Approval queue: what needs approval, and does priority order matter on the server?** | BBEW + backend (Phase 7) | Manual reordering is saved, and the oldest requests come first by default. |
| 8 | **Dashboard KPI definitions.** Is revenue inc or ex VAT? Does it include cancelled or refunded orders? (The trade share was dropped with the admin review's dashboard.) | BBEW finance | Revenue inc VAT. No margins are shown. |
| 9 | **Production domains.** The panel and the API must share a parent domain because the cookies are `SameSite=Lax`. | DevOps | Assumes `admin.bbew.co.uk` and `api.bbew.co.uk`. |
| 10 | **Hosting of the panel.** Vercel, a container next to the API, or static export? | DevOps | Default `next build && next start` on port 3001. |
| 11 | ~~Pagination and search on the server for orders.~~ **Answered:** the orders API pages and searches; live lists read up to 500 rows. | — | Tabs the API cannot filter (quote status after expiry, customer type, payment status) filter the loaded rows. |
| 14 | **Totals for lists.** The paged APIs return no totals, so board columns count only what's loaded. The KPI rows have their own summary endpoints since 28 Dec 2026 ([backend-review.md](backend-review.md#kpi-summary-endpoints)). | Backend | Counts show what is loaded; later pages load as they are opened. |
| 15 | **Customer list sorting.** The API returns newest first only. Do staff need to sort by name, or by value once orders exist? | BBEW + backend | No sort control on Customers. |
| 12 | **Audit log screen.** Should admins be able to view the audit events the backend records? | BBEW | Not built. |
| 16 | **Catalogue decisions the backend left open (BBEW-Backend ADR 0006):** BBEW's CSV column format; whether imports may create brands and categories; whether approving an import row that publishes also needs `catalogue:PUBLISH`; whether someone else must approve your own upload; whether visibility needs its own permission; thumbnails; several values per specification; tag deletion removing the tag from products. | BBEW + backend | The panel follows the backend's interim behaviour and shows the server's messages. |
| 17 | **Prices, stock and variants on products.** Designs 69 and 70 show them; the catalogue API has none. | Backend (pricing and inventory phases) | Left out of the product list and editor (owner's choice); the Dashboard's low-stock count is still mocked. |
| 18 | **Product sorting.** The API lists newest first only. Do staff need to sort by name or SKU? | BBEW + backend | No sort control on Products. |
| 19 | **KPI cards that need a backend feature.** The KPI rows (ADR 0010) include design cards with no data yet: dormant customers and customer discounts; staff MFA and access requests; product sub-products, stock, offers, sponsorship and the 10,000-listing limit; draft, archived and featured categories; active tags and tag coverage; returned and guest orders; quotations and baskets; approval states other than pending. Which does BBEW want, and how is "dormant" defined? | BBEW + backend | Sample figures in mock mode, "Not available yet" in live mode. The Trade application "Under review" card shows "More information" instead. |
| 20 | **Customer create and edit.** Can staff create accounts for customers (designs 28, 38), and does a staff-created Trade account skip the application? | BBEW + backend | The mock creates Retail accounts active and Trade accounts approved, sends nothing, and keeps the email read-only on edit. |
| 21 | **Support SLA hours.** Are SLA targets in business hours (which days and times, bank holidays)? | BBEW | The mock counts wall-clock minutes. |
| 22 | **Company details source.** Invoices and credit notes print company details from a frontend constant; should they come from the Settings API? | Backend | Live invoices, credit notes and receipts print the seller stored by the API ("[not set]" until the backend's company settings are filled in); sample details are mock only. |
| 23 | **Dispatch details.** Carrier and tracking number were added to the API on 28 Dec 2026. It still has no parcel count. | Backend | Live mode writes the parcel count into the fulfilment note. |
| 24 | **Extending a quote.** Is a new version with the same lines the right way to extend validity, or should the API change `validUntil` on the current version? | BBEW + backend | A new version is sent, so the customer is told again. |
| 25 | **Quote discount approval.** Designs 157–160 hold quotes with a discount over 10% for approval. Does BBEW want this, and at what limit? | BBEW + backend | Mock only; live quotes take unit prices and have no approval. |
| 26 | **Who converts a quote to an order?** The API leaves it to the customer at checkout; the design lets staff do it. | BBEW + backend | "Convert" says "not available" live. |
| 27 | **Stock alerts.** Should alerts be records staff acknowledge, or is the low/out-of-stock status enough? | BBEW + backend | Alerts are derived from stock status; acknowledging is mock only. |
| 28 | **Hiding actions by permission.** Live screens hide menus by `*:VIEW`, but edit buttons on orders, quotes, inventory and pricing still show and the API answers 403. Hide them per permission? | Frontend | Buttons show; the API's message is shown on 403. Only the delivery charge button checks `orders_settings:EDIT`. |
| 29 | **Customer codes.** Designs show an account code (e.g. "C-1042"); the accounts API has none. | BBEW + backend | Live pickers show names only. |
| 30 | **Product data import contract.** The client's workbook (418 template headings, 558-attribute library, 30 data standards) needs decisions on import format, duplicate and unclear headings, units, blank/unknown/not-applicable, scope of proposed fields, source of truth, pricing columns and variants. See [product-data-dictionary.md](product-data-dictionary.md). | BBEW + backend + frontend | Nothing imported from it yet; the current importer ignores the template's specification headings. |
| 31 | **Dynamic specification fields (ADR 0012), provisional choices:** template headings use the bare code (uploads also match names); the Excel template is generated in the browser; the header row is found automatically; unrecognised columns are dropped and listed; in live mode a specification with product values can't be deleted until the backend supports it; the typed name is asked only when the specification is in use. | BBEW | Built as described in [ADR 0012](decisions/0012-dynamic-specification-fields.md). |
| 32 | ~~Brand logo.~~ **Answered 26 Dec 2026** (ADR 0016). | — | See question 1. |
| 33 | ~~Blue accents.~~ **Answered 26 Dec 2026:** approved for links, charts and selected information (ADR 0016). | — | `--link`, `--info`, `--chart-1`. |
| 34 | **Refund approval.** Designs 120–124 and 165 have finance approve a refund before it is paid. The API pays at once to anyone with `refunds:CREATE`. Is that acceptable? | BBEW + backend | Live: a confirmation dialog, no approval. Mock: the designs' approval. |
| 35 | **Refund amounts.** Should staff be able to refund a typed amount (goodwill, restocking deduction)? The API refunds whole units and delivery only. | BBEW + backend | Custom amount is mock only. |
| 36 | **Manual invoices, credit notes and Trade terms.** Will BBEW invoice on terms or by BACS, or write invoices by hand? The API issues them only for online payments and refunds. | BBEW + backend | Mock only; live pages say so. |
| 37 | **Reconciliation panel and Held tab.** No design covers either. Are they right on the Payments screen? | BBEW / design | Built on `/payments` (ADR 0015). |
| 38 | **Refund number.** The API has none. | Backend | Shown as `R-` plus the last eight characters of the id. |
| 39 | **Campaign consent.** May campaigns go to every account that has not unsubscribed, or only to people who opted in? The API only emails subscribers. | BBEW + backend | Mock: everyone who has not unsubscribed. |
| 40 | **Approval queue scope.** Are prices, discounts, products and refunds the right changes to approve? | BBEW | Those four (ADR 0017). |
| 41 | **Dormancy.** Is a minimum of two orders right, and should only active accounts count? | BBEW | Yes to both. |
| 42 | **Owner-only permissions.** May the Owner still give a sub-admin the Roles, Approval queue or Staff permission? | BBEW | Yes; sub-admins can't see or set them. |
| 43 | **"Customer" invoice tab.** Is it all account holders, Trade and Retail together? | BBEW | Yes; guests have their own tab. |
| 44 | **Forgotten staff passwords.** If only the Owner changes them, should "Forgot password" go for staff? | BBEW + backend | Still there; the Owner needs it. |
| 45 | **Features behind the last 15 KPI cards.** See [Questions for the client](#questions-for-the-client-15-figures-waiting-for-a-decision) above (also covers 3, 25, 34 and 36). | BBEW | "Not available yet" in live mode ([list](backend-review.md#waiting-for-a-decision-15-cards)). |
| 46 | ~~Unconfirmed collections.~~ **Answered 28 Dec 2026:** the order completes when staff mark it collected; the customer confirms nothing. | — | See ADR 0017. |
| 47 | **Recovered baskets.** Is an order within 7 days of a reminder the right measure? | BBEW | Yes. |
| 13 | **Pin motion to 14.x?** See [known-issues.md](known-issues.md). | Frontend | Staying on 15.0.2 with the workaround. |

When a question is answered, record the decision in `docs/decisions/` and update the code
and this table.
