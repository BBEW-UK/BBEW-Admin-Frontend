# Build plan: every Stitch design on mock data

Owner's request (19 Dec 2026): build **all** the admin designs in `docs/designs/` on mock
data, so APIs can be wired in module by module as the backend ships them. Designs 17–20
(business calendar, collapsed sidebar, dashboard states, command palette) were removed by
the owner and are out of scope; the already-built collapsed sidebar and command palette
stay.

Conventions (see also `docs/architecture.md`):

- Each status screen in a design set (e.g. 40 pending, 41 processing orders) is a **tab**
  of one list route, as Orders and Customers already do. A tab can be opened directly with
  `?tab=`.
- Popups, drawers and calculators in a design set are **dialogs or drawers** on the
  screen they belong to, not routes.
- Record pages use `?id=` (`/quotations/view?id=`), never `[id]` segments (ADR 0009).
- Data comes from `src/lib/services/<module>.js`, built with `defineService`; mock data
  lives in `src/lib/mock/<module>.js` and is deterministic.
- Lists use `DataTable` (cards on phones, a table from `lg`), `ListToolbar` and the KPI row.

Status: ⬜ to do · 🟨 in progress · ✅ built (mock) · 🔌 live API

## Modules

| Area | Designs | Routes | Status |
| ---- | ------- | ------ | ------ |
| Sign-in and password | 01–09 | `/login`, `/forgot-password`, `/reset-password` | ✅ 🔌 |
| Dashboard | 16 | `/dashboard` | ✅ |
| Customers | 21–28 | `/customers` (type and status tabs, 360 detail, add/edit drawers, CSV export), `/customers/discounts` | 🔌 list, detail, status, members, 360 activity (orders and quotes), pricing · ✅ add/edit, export, customer pricing list |
| Trade accounts | 29–38 | Trade tab of `/customers`, `/trade-applications`, `/pricing` | 🔌 accounts, applications, pricing · ✅ add/edit |
| Orders | 39–50, 172–173 | `/orders`, `/orders/view?id=` (edit, dispatch, cancel, documents), `/orders/new`, `/orders/delivery`, `/orders/collection` (Click & Collect), `/orders/payments` | 🔌 list, detail, confirm, fulfilment, dispatch, cancel, notes, delivery charge, payments, export · ✅ create, edit, guest orders |
| Guests | 51–62 | `/guests`, `/guests/view?id=`, `/guests/edit?id=`, `/guest-orders`, `/guest-baskets`, `/guest-payments` | ✅ |
| Categories | 63–68 | `/categories` (tree, add/edit, specifications; products link to `/products?category=`) | 🔌 |
| Products | 69–79 | `/products` (status tabs, bulk, export), `/products/new`, `/products/edit?id=`, `/catalogue-setup` (tags, brands, specifications), `/imports` | 🔌 |
| Roles and access | 80–93 | `/roles`, `/staff`, `/approvals`, `/access-requests`, `/my-requests`, `/approval-rules`, `/audit-logs`, `/security-sessions`, `/admin-profile` | 🔌 roles, staff, approvals · ✅ governance |
| Quotations | 94–101, 157–160 | `/quotations`, `/quotations/new`, `/quotations/edit?id=`, `/quotations/view?id=` | 🔌 list, detail, start, versions, messages, cancel · ✅ drafts, % discounts, approval, emails, conversion |
| Baskets | 102–107 | `/baskets`, `/baskets/view?id=` | 🔌 abandoned list · ✅ basket detail, recovery, guest baskets |
| CMS | 108–114 | `/cms`, `/cms/homepage`, `/cms/banners`, `/cms/pages`, `/cms/contact`, `/cms/header-footer`, `/cms/policies` | ✅ |
| Blogs and news | 115–119 | `/blog`, `/blog/new`, `/blog/edit?id=`, `/blog/categories`, `/blog/publication`, `/news` (ADR 0017), `/campaigns` | ✅ |
| Refunds | 120–124, 165–166 | `/refunds`, `/refunds/view?id=`, `/refunds/new` | 🔌 list, detail, by item, everything left · ✅ approval, BACS, custom amount |
| Inventory | 125–131 | `/inventory`, `/inventory/stock`, `/inventory/adjustments`, `/inventory/movements`, `/inventory/alerts` | 🔌 stock, adjustments, transfers, incoming, levels, movements, alerts (from stock status) · ✅ acknowledging alerts |
| Revenue | 136–142 | `/revenue`, `/revenue/daily`, `/revenue/monthly`, `/revenue/yearly`, `/revenue/customers`, `/revenue/reports` | ✅ |
| Settings | 143–152 | `/settings` (my account, 146 and 148), `/settings/general`, `/settings/business`, `/settings/contact`, `/settings/sub-admins`, `/settings/products`, `/settings/categories`, `/settings/vat-delivery`, `/settings/notifications`, `/settings/collection-stores` | ✅ (my account 🔌) |
| Invoices | 153–156 | `/invoices`, `/invoices/new`, `/invoices/edit?id=`, `/invoices/view?id=` | 🔌 list, detail, PDF, email, export · ✅ drafts, manual invoices, payments, void |
| Returns | 161–164 | `/returns`, `/returns/new`, `/returns/view?id=` | ✅ |
| Credit notes | 167–169 | `/credit-notes`, `/credit-notes/new`, `/credit-notes/view?id=` | 🔌 list, detail, PDF, email, export · ✅ manual notes, void |
| Payments | 170–171, 174 | `/payments`, `/payments/receipt?id=` | 🔌 list, sync, held refunds, reconciliation, receipt · ✅ verification, BACS |
| Support | 175–224 | `/support`, `/support/tickets` (status tabs 180–189), `/support/tickets/view?id=` (popups 195–214, 221), `/support/tickets/new`, `/support/analytics`, `/support/agents`, `/support/agents/view?id=`, `/support/categories`, `/support/templates`, `/support/feedback`, `/support/notifications`, `/support/settings` | ✅ |

✅ screens run on mock data in every mode; in live mode (`NEXT_PUBLIC_API_MODE=live`) a
module without a backend API shows the "not available yet" state (`ApiNotAvailableError`),
and mock-only features of live modules say the same (ADR 0011 lists them for orders,
quotes, baskets, inventory and pricing). Backend needs found while building are in `docs/backend-review.md`
("Found while building the mock screens").

Update this table as each module lands.
