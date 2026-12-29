# API integration

How the admin panel talks to BBEW-Backend. Backend reference: `BBEW-Backend/docs/api/`
(`auth.md`, `admin.md`, `customers.md`, `trade-applications.md`) and Swagger UI at
`http://localhost:4000/api/docs/`.

## Modes

| `NEXT_PUBLIC_API_MODE` | Auth                                    | Module data                                      |
| ---------------------- | --------------------------------------- | ------------------------------------------------ |
| `live` (default)       | Real cookie + CSRF flow                 | Real API where it exists; "API not available yet" otherwise |
| `mock`                 | Fake session in `sessionStorage`        | Deterministic in-memory sample data              |

Mock mode lets screens be built and reviewed without a running backend (ADR 0003). Its
data for live modules has the real API's shapes and rules. A "Mock data" strip is shown at
the top of every screen, including sign-in, whenever it is on.

## Endpoint map

### Implemented in the backend and wired here

| UI action                      | Call                                        | File |
| ------------------------------ | ------------------------------------------- | ---- |
| Sign in                        | `POST /auth/admin/login`                    | `lib/api/auth.live.js` |
| Restore session on load        | `GET /auth/admin/session`                   | `AuthProvider` |
| Silent refresh on 401          | `POST /auth/admin/refresh`                  | `lib/api/http.js` + `AuthProvider` |
| Sign out                       | `POST /auth/admin/logout`                   | `UserMenu` |
| Sign out everywhere            | `POST /auth/admin/logout-all`               | Settings → Security |
| Change password                | `POST /auth/admin/password`                 | Settings → Security |
| Forgot password                | `POST /auth/password-reset/request` `{ email, realm: 'admin' }` | `/forgot-password` |
| Reset password from email link | `POST /auth/password-reset/confirm`         | `/reset-password?token=` |
| API health                     | `GET /health`                               | Settings → System |
| Load my roles and permissions  | `GET /admin/me/access`                      | `AuthProvider` (after session and login) |
| Accept a staff invitation      | `POST /auth/invitations/accept` `{ token, password }` | `/accept-invitation?token=` |

| Screen | Calls (all under `/admin`) | Service |
| ------ | -------------------------- | ------- |
| Customers | `GET /customer-accounts?q=&memberEmail=&accountType=&accountStatus=&tradeApplicationStatus=&creditStatus=&cursor=`, `GET /customer-accounts/:id`, `POST …/:id/status`, `POST …/:id/trade-status`, `POST …/:id/members`, `PATCH`/`DELETE …/:id/members/:userId` | `services/customers.js` |
| Trade applications | `GET /trade-applications?status=&cursor=`, `GET /trade-applications/:id`, `GET …/:id/documents/:documentId` (file), `POST …/:id/decisions` | `services/tradeApplications.js` |
| Staff | `GET /staff?cursor=`, `POST /staff`, `POST /staff/:userId/invitation`, `POST /staff/:userId/roles`, `DELETE /staff/:userId/roles/:roleId` | `services/administration.js` |
| Roles & permissions | `GET /permissions`, `GET /roles`, `POST /roles`, `PATCH /roles/:id`, `DELETE /roles/:id` | `services/administration.js` |
| Products | `GET /catalogue/products?q=&status=&visibility=&brandId=&categoryId=&tagId=&rangeId=&cursor=`, `GET`/`PATCH`/`DELETE …/:id`, `POST /catalogue/products`, `POST …/:id/status`, `PUT …/:id/relations`, `POST …/:id/images` (file), `PATCH`/`DELETE …/:id/images/:imageId`, `POST …/:id/documents` (file), `PATCH`/`DELETE …/:id/documents/:documentId`, `POST /catalogue/products/bulk`, `POST …/bulk/status`, `GET …/export?status=` (CSV) | `services/catalogue.js` (`productsService`) |
| Categories, brands, tags, specifications, ranges | `GET`/`POST /catalogue/categories`, `GET`/`PATCH`/`DELETE …/:id`, `PUT …/:id/attributes`; `/catalogue/brands` (+ `PUT`/`DELETE …/:id/logo`), `/catalogue/tags`, `/catalogue/attributes`, `/catalogue/ranges` (+ `PUT`/`DELETE …/:id/accounts/:accountId`) | `services/catalogue.js` (`taxonomyService`) |
| Imports | `GET /catalogue/imports/template` (CSV), `POST /catalogue/imports` (file), `GET /catalogue/imports?status=&cursor=`, `GET …/:id`, `GET …/:id/rows?action=&state=&cursor=`, `POST …/:id/decisions`, `POST …/:id/cancel`; `GET /catalogue/search/failed?sort=&days=` | `services/catalogue.js` (`importsService`) |
| Orders, delivery | `GET /orders?status=&fulfilmentStatus=&method=&search=&accountId=&from=&to=&page=&pageSize=`, `GET /orders/:id`, `POST …/:id/confirm`, `POST …/:id/fulfilment`, `POST …/:id/cancel`, `POST …/:id/notes`, `GET`/`PUT /orders/delivery-settings` | `services/orders.js` |
| Quotes | `GET /quotes?accountId=&page=&pageSize=`, `POST /quotes`, `GET /quotes/:id`, `POST …/:id/versions`, `POST …/:id/messages`, `POST …/:id/cancel`; editor hints from `POST /pricing/preview` | `services/quotations.js` |
| Abandoned baskets | `GET /carts/abandoned?inactiveHours=24&page=&pageSize=` | `services/baskets.js` |
| Inventory | `GET /inventory/warehouses`, `GET /inventory/stock?q=&status=&warehouseId=&page=`, `GET …/stock/:productId`, `GET`/`POST /inventory/adjustments`, `POST …/transfers`, `PUT …/thresholds`, `PUT …/incoming`, `GET …/movements?type=&cursor=` | `services/inventory.js` |
| Pricing | `GET`/`POST /pricing/price-lists`, `PATCH …/:id`, `GET`/`PUT …/:id/prices`, `POST …/:id/prices/remove`; `GET`/`POST /pricing/customer-groups`, `GET`/`PATCH …/:id`, `PUT`/`DELETE …/:id/members/:accountId`; `GET /pricing/accounts/:id`, `PUT …/price-list`, `POST …/agreed-prices`, `DELETE /pricing/agreed-prices/:id`; `GET`/`POST /pricing/promotions`, `PATCH …/:id`; `POST /pricing/preview` | `services/pricing.js` |
| Payments | `GET /payments?status=&page=`, `GET …/:id`, `POST …/:id/sync`, `POST …/:id/refund` (held payments), `GET /payments/orders/:orderId`, `GET /payments/reconciliation?from=&to=`, `GET /payments/events?state=FAILED`, `POST …/events/:id/retry` | `services/payments.js` |
| Refunds | `GET`/`POST /refunds`, `GET …/:id`, `POST …/:id/sync` | `services/refunds.js` |
| Invoices, credit notes | `GET /invoices?search=&page=`, `GET …/:id`, `GET …/:id/pdf`, `POST …/:id/resend`, `GET /invoices/export?from=&to=`; the same under `/credit-notes`; `GET /orders/export` | `services/invoices.js`, `services/creditNotes.js`, `services/orders.js` |
| Customer 360 activity | `GET /orders?accountId=`, `GET /quotes?accountId=&status=` | `services/customers.js` |

Lists are cursor-paginated: services return `{ items, nextCursor }` (from
`meta.nextCursor`) and screens use `usePagedResource` with `useCursorPages` and
numbered pages (**Load more** on the import review and the Trade applications board).
Document downloads use `apiDownload()`, which returns a Blob with the same refresh and CSRF
handling as `apiRequest`; `saveBlob()` saves it. The API doesn't expose
`Content-Disposition` through CORS, so CSV file names are made in the panel
(`bbew-products-<date>.csv`).

Refunds send an `Idempotency-Key` header (`apiRequest(path, { headers })`, key from
`useIdempotencyKey`), so repeating a request never refunds twice.

Uploads pass a `FormData` body (`fileBody(file)`, field `file`): `apiRequest` then leaves
out the JSON `Content-Type` so the browser sets the multipart boundary. Media URLs in
catalogue responses are paths on the API host (`/api/v1/media/…`); the services make them
absolute with `mediaUrl()` so images load from the panel's own origin.

Pages that need an id use a query parameter (`/products/edit?id=`,
`/imports/review?id=`) rather than a `[id]` segment. The admin shell reads the pathname
outside a Suspense boundary, so a dynamic segment would stop the page being prerendered
(Cache Components); the page reads `useSearchParams()` inside `<Suspense>` instead.

### Planned (mocked until the backend module ships)

Paths follow `BBEW_BACKEND_CONTEXT.md` §8.1 and are **not final**.

| Screen             | Service file                  | Likely endpoints                           | Backend phase |
| ------------------ | ----------------------------- | ------------------------------------------ | ------------- |
| Orders             | `services/orders.js`          | `GET /orders`                              | 5             |
| Approvals          | `services/approvals.js`       | `GET /approvals`, reorder, decide          | 7             |
| Dashboard          | `services/dashboard.js`       | reporting read models                      | 7             |

## The HTTP client (`lib/api/http.js`)

`apiRequest(path, { method, body, signal, retry, withMeta })`:

- Prefixes `NEXT_PUBLIC_API_BASE_URL`, sends `credentials: 'include'` and
  `cache: 'no-store'`.
- Adds `X-CSRF-Token` to POST/PUT/PATCH/DELETE when a token is held.
- Resolves to `data` (or `{ data, meta, status }` with `withMeta: true`, e.g. to tell an
  invitation's 201 from 200); `204` resolves to `null`.
- Throws `ApiError`. Network failure is `NETWORK_ERROR`; a non-JSON error body is
  `HTTP_<status>`.
- `401 UNAUTHENTICATED` → one shared refresh → retry once. `403 CSRF_TOKEN_INVALID` →
  re-read session → retry once. A second failure is thrown (no loops).
- Auth endpoints that must not trigger refresh (`login`, `refresh`, `logout`, reset)
  pass `retry: false`.

## Error codes the UI handles

| Code | Where it shows |
| ---- | -------------- |
| `INVALID_CREDENTIALS` | Sign-in banner (also covers "no admin access"); wrong current password in Settings |
| `ACCOUNT_DISABLED` | Sign-in banner |
| `RATE_LIMITED` | Any form banner |
| `PASSWORD_POLICY_VIOLATION` | Field message built from `details[].code` |
| `TOKEN_INVALID_OR_EXPIRED` | Reset-password "link does not work" state |
| `VALIDATION_ERROR` | Field messages via `fieldErrors()` |
| `UNAUTHENTICATED` / `REFRESH_TOKEN_INVALID` | Silent refresh, then redirect to sign-in |
| `CSRF_TOKEN_INVALID` | Silent recovery, then banner |
| `ORIGIN_NOT_ALLOWED` | Banner telling the developer to fix `CORS_ALLOWED_ORIGINS` |
| `MFA_REQUIRED` | Banner only. MFA step UI is pending the backend decision |
| `NETWORK_ERROR` | Banner on sign-in if the API is unreachable at start-up |
| `FORBIDDEN` | Toast or form banner; pages and buttons are hidden by permission first |
| Catalogue codes (`NAME_TAKEN`, `SLUG_TAKEN`, `SKU_TAKEN`, `IN_USE`, `PRODUCT_VERSION_CONFLICT`, `PRODUCT_NOT_PUBLISHABLE`, `ATTRIBUTE_NOT_APPLICABLE`, `CATEGORY_DEPTH_EXCEEDED`, `UNSUPPORTED_FILE_TYPE`, `FILE_TOO_LARGE`, `IMPORT_NOT_IN_REVIEW` …) | Next to the field they concern where there is one (the product editor and the catalogue dialogs map them), otherwise in the form banner or a toast. A version conflict offers to reload the product |
| Admin, customer and Trade rule codes (`ROLE_IN_USE`, `LAST_OWNER`, `SELF_ROLE_CHANGE_FORBIDDEN`, `INVALID_STATUS_CHANGE`, `LAST_ACCOUNT_OWNER`, `USER_NOT_FOUND`, `INVALID_TRADE_DECISION`, `DECISION_MESSAGE_REQUIRED`, `SELF_REVIEW_FORBIDDEN` …) | Plain-English message next to the action that failed |

Copy lives in `lib/api/errors.js`.

## Permissions

`GET /admin/me/access` is loaded with the session. `useAuth().can(key)` checks it (owners
can do everything; `lib/auth/permissions.js` lists the keys). Navigation items and pages
declare a `permission`, and buttons check theirs. A user who loses their last role gets
`401` on the next request and is sent to sign in.

## Wiring a module to the real API

When a backend module ships (e.g. Marketing):

1. Read its OpenAPI schema in Swagger UI.
2. Add a `live` object next to `mock` in `src/lib/services/<module>.js` with the same
   method names, calling `apiRequest`. Map the response to the shape the view uses if
   they differ (keep mapping in the service, not the view).
3. Pass it to `defineService({ module, phase, mock, live })`.
4. Update the field table in [modules.md](modules.md) and remove "provisional".
5. If the endpoint is paginated, use `withMeta: true` and add paging to the view.

No view should change unless the real data has new fields to show.

## Local setup with the backend

```bash
# BBEW-Backend
pnpm db:up && pnpm db:migrate && pnpm dev      # :4000

# BBEW-Admin-Frontend (.env.local: NEXT_PUBLIC_API_MODE=live)
pnpm dev                                       # :3001
```

The backend's `.env` must list `http://localhost:3001` in `CORS_ALLOWED_ORIGINS` (it does
by default) and keep `AUTH_COOKIE_SECURE=false` for plain-http localhost.

In production the panel and API must share one parent domain because the cookies are
`SameSite=Lax` (`admin.bbew.co.uk` + `api.bbew.co.uk`). Set
`NEXT_PUBLIC_API_BASE_URL=https://api.bbew.co.uk/api/v1` at build time.
