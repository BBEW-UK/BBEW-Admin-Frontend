# BBEW Admin

Admin panel for the BBEW UK electrical wholesale platform. Built with Next.js (App Router)
in **JavaScript** with Tailwind CSS v4, `motion` for animation and `dnd-kit` for drag and
drop. It talks to [BBEW-Backend](../BBEW-Backend) over its versioned REST API.

Mobile first: every screen is designed for a phone, then scales up to tablet and desktop.

> **Status (25 Dec 2026).** Wired to the real API: sign-in and sessions, password
> change/reset, staff invitations, permission-based menus, **Customers**, **Trade
> applications**, **Staff**, **Roles & permissions** and the **catalogue** (Products,
> Categories, Catalogue setup, Imports), **Orders**, **Quotations**, **Inventory**, **Pricing**,
> **Payments**, **Refunds**, **Invoices** and **Credit notes**. The approval queue, the dashboard,
> content, support and reports still run on mock data. The layout follows the Stitch designs in `docs/designs/`; colours and
> fonts follow the client's admin review (see [docs/design-system.md](docs/design-system.md)).

## Quick start

Requirements: Node.js 24 LTS (`.nvmrc`) and pnpm 9.

```bash
pnpm install
cp .env.example .env.local   # defaults to mock mode
pnpm dev                     # http://localhost:3001
```

In mock mode, sign in with **any email and any password of 10+ characters**. The password
`wrong-password` shows the error state. An email containing `viewer` (for example
`viewer@bbew.co.uk`) signs in with a read-only role, to try the permission-based menus
and buttons; any other email is an owner. A "Mock data" strip is always visible at the top
of the screen.

### Against the real backend

1. Start BBEW-Backend (`pnpm db:up && pnpm db:migrate && pnpm db:seed && pnpm dev` in
   that repo). It listens on `http://localhost:4000` and already allows
   `http://localhost:3001` in CORS.
2. If nobody can sign in yet, create the first owner in the backend repo:
   `pnpm admin:create-owner --email you@example.com --first-name You --last-name Owner`.
   It prints an invitation link: open it on this app
   (`http://localhost:3001/accept-invitation?token=…`) to set a password.
3. In `.env.local` set `NEXT_PUBLIC_API_MODE=live` and restart `pnpm dev`.
4. Orders, approvals and the dashboard show "API not available yet" until their
   backend modules exist. Invite more staff from **Staff**; their emails (and reset links)
   are written to the API log in local development.

## Scripts

| Command      | What it does                                    |
| ------------ | ----------------------------------------------- |
| `pnpm dev`   | Dev server on port 3001 (matches `ADMIN_URL`)   |
| `pnpm build` | Production build (also validates prerendering)  |
| `pnpm start` | Serve the production build on port 3001         |
| `pnpm lint`  | ESLint (Next.js core-web-vitals + React hooks)  |

## Environment

| Variable                   | Default                        | Purpose                                                  |
| -------------------------- | ------------------------------ | -------------------------------------------------------- |
| `NEXT_PUBLIC_API_BASE_URL` | `http://localhost:4000/api/v1` | BBEW API base, called directly from the browser          |
| `NEXT_PUBLIC_API_MODE`     | `live`                         | `mock` = fake session + sample data; `live` = real API   |

Both are inlined at build time, so rebuild after changing them. Unset means `live`, so a
forgotten variable can never ship mock sign-in.

## Screens

| Route                 | What it is                                              | Backend dependency |
| --------------------- | ------------------------------------------------------- | ------------------ |
| `/login`              | Staff sign-in                                           | **Live now**       |
| `/forgot-password`    | Request a reset email                                   | **Live now**       |
| `/reset-password`     | Target of the emailed link (`?token=`)                  | **Live now**       |
| `/accept-invitation`  | Invited staff set their first password (`?token=`)      | **Live now**       |
| `/settings`           | Profile and your access, password, sign out everywhere, API info | **Live now** |
| `/dashboard`          | KPIs, orders trend, work queues, recent orders          | Phase 7 reporting  |
| `/orders`             | Orders by status, expandable details                    | Live (ADR 0011)    |
| `/payments`, `/refunds` | Payments, reconciliation, refunds                     | Live (ADR 0015)    |
| `/invoices`, `/credit-notes` | VAT documents, PDF, email, export                | Live (ADR 0015)    |
| `/products`           | Products: search, filters, bulk edits, CSV export, delete drafts | **Live now** |
| `/products/new`, `/products/edit?id=` | Product editor: details, specifications, visibility, images, documents, links, publish | **Live now** |
| `/categories`         | Category tree (3 levels) and each category's specifications | **Live now** |
| `/catalogue-setup`    | Brands, tags (with colours) and specifications           | **Live now**       |
| `/imports`, `/imports/review?id=` | CSV product imports with row review, and searches with no results | **Live now** |
| `/customers`          | Accounts: search, filters, members, addresses, status and Trade access changes | **Live now** |
| `/trade-applications` | Review board: decisions, documents, internal notes     | **Live now**       |
| `/staff`              | Staff list, adding staff, passwords, roles               | **Live now**       |
| `/roles`              | Roles and their permissions                             | **Live now**       |
| `/approvals`          | Sub-admins' changes: approve or reject, also in bulk     | Phase 7            |
| `/ui-kit`             | Living reference of every interaction pattern           | none               |

## Documentation

| Document                                         | Read it for                                               |
| ------------------------------------------------ | --------------------------------------------------------- |
| [docs/backend-review.md](docs/backend-review.md) | What the backend provides today and what it means here    |
| [docs/architecture.md](docs/architecture.md)     | Structure, rendering model, auth, data flow, conventions  |
| [docs/api-integration.md](docs/api-integration.md) | Endpoint map, cookie + CSRF flow, mock vs live, adding a module |
| [docs/modules.md](docs/modules.md)               | Each screen and the data shape it assumes                 |
| [docs/design-system.md](docs/design-system.md)   | Tokens, theming, layout rules, components                 |
| [docs/animations.md](docs/animations.md)         | Every interaction pattern and how to use it               |
| [docs/open-questions.md](docs/open-questions.md) | Decisions still needed                                    |
| [docs/known-issues.md](docs/known-issues.md)     | Known library issues and workarounds                      |
| [docs/decisions/](docs/decisions/)               | Architecture decision records                             |

Coding agents: read [AGENTS.md](AGENTS.md) first.

## Layout

```text
src/
  app/                    routes only (thin page.js files)
    (auth)/               login, forgot-password, reset-password
    (admin)/              authenticated screens; layout renders the shell
  features/<screen>/      the client view for each screen
  components/
    ui/                   design-system components (Button, Tabs, Dialog, ...)
    layout/               shell: sidebar, mobile chrome, page header
    feedback/             toasts and undo
  lib/
    api/                  HTTP client, errors, auth API (live + mock)
    auth/                 AuthProvider (session state, CSRF token in memory)
    services/             one module per backend module (mock now, live later)
    mock/                 deterministic sample data
    hooks/                useResource, media queries
    config.js format.js motion.js cn.js
docs/                     project documentation
```
