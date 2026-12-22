# Architecture

## Stack

| Concern       | Choice                                                         |
| ------------- | -------------------------------------------------------------- |
| Framework     | Next.js 16.5 App Router, `cacheComponents` + `partialPrefetching` on |
| Language      | JavaScript (ES modules, JSX). No TypeScript (ADR 0001)          |
| Styling       | Tailwind CSS v4 via `@tailwindcss/turbopack`; tokens in `globals.css` |
| Animation     | `motion` (`motion/react`) (ADR 0004)                            |
| Drag and drop | `@dnd-kit/core` + `@dnd-kit/sortable` (ADR 0004)                |
| Icons         | `lucide-react`                                                 |
| Package manager | pnpm 9, Node 24 (same as the backend)                        |

## Folder rules

- `src/app/**/page.js` files are thin Server Components: export `metadata`, render
  `<AdminPage><SomethingView /></AdminPage>`. No logic.
- `src/features/<screen>/` holds the client view(s) for one screen. Feature code may use
  `components/`, `lib/` and its own files, never another feature's files.
- `src/components/ui/` is the design system. Components are generic and know nothing
  about BBEW data.
- `src/lib/services/<module>.js` is the only place a screen gets business data from.
  One service per backend module.
- `src/lib/api/` is the only code that calls `fetch`.

## Rendering model

The admin session lives in HTTP-only cookies **on the API host**. Neither this app's
JavaScript nor its Next.js server can read them, so:

- Pages prerender a static shell (layout, navigation, skeletons) at build time.
- In the browser, `AuthProvider` calls `GET /auth/admin/session`. Until it answers,
  pages show skeletons; afterwards they load data with `useResource` (an effect-based
  loader) through the services.
- Nothing authenticated is fetched on the server. If a future need arises (e.g. server
  rendering of reports), use the backend's bearer flow from server code (ADR 0002 in
  the backend), never forward browser cookies.

### Cache Components consequences

`cacheComponents` is on (scaffold default for Next 16.5). It changes four things:

1. **Instant-navigation validation.** Every route segment must be in the render tree
   during prerender. The admin layout therefore always renders `{children}`; the session
   guard (`AdminPage`) lives inside each page. A layout that withholds `{children}` or
   suspends above them breaks validation (see `components/layout/AdminShell.js`).
2. **Activity.** Navigating away hides the previous route (React `<Activity>`) instead of
   unmounting it. Up to 3 routes stay alive. Effects re-run when a route is shown again,
   so `useResource` refetches quietly while showing the last data. Transient UI must reset
   when hidden: `Dialog` and `UserMenu` close themselves in a `useLayoutEffect` cleanup.
   Anything that must survive navigation (pending undo deletes, toasts) lives in root
   providers.
3. **Deterministic render.** No `Date.now()`, `new Date()`, `Math.random()` or
   `crypto.randomUUID()` during render of anything that prerenders. Use them in effects or
   event handlers. Mock data uses a seeded PRNG and fixed dates for this reason.
4. **No dynamic segments under the shell.** The admin shell reads `usePathname()` outside
   any Suspense boundary, so a `[id]` route would stop prerendering. Pages for one record
   use a query parameter (`/products/edit?id=`, `/imports/review?id=`) and read
   `useSearchParams()` inside `<Suspense>` in the page.

## Authentication

`src/lib/auth/AuthProvider.js` owns session state:

```
status: 'loading' | 'authenticated' | 'unauthenticated'
user, sessionExpiresAt, bootError (API unreachable on first check)
access: { isOwner, roles, permissions } | null   (GET /admin/me/access)
login(), logout(), logoutAll(), changePassword(), refreshAccess(), can(permission)
```

- Access is loaded before `status` becomes `'authenticated'`, so menus never show items the
  user can't open. If it can't be loaded, `access` is `null` and everything is shown (the
  API still decides). Nav items with a `permission` stay hidden until it has loaded.
- `<AdminPage permission="…">` shows a "no access" state instead of the page.

- The CSRF token is stored only in module memory in `lib/api/http.js`.
- `AuthProvider` registers two handlers with the HTTP client:
  - **refresh:** on `401 UNAUTHENTICATED`, `POST /auth/admin/refresh` once (shared by
    concurrent requests), store the new CSRF token, retry. If refresh fails, the session
    is cleared and `AdminPage` sends the user to `/login?next=<path>`.
  - **CSRF recovery:** on `403 CSRF_TOKEN_INVALID`, re-read `GET /session`, retry once.
- `/login` validates `next` to same-app relative paths only (no open redirects).
- The reset-password page reads `?token=` after mount and removes it from the address bar.
- Frontend guards and permission checks are UX only. The API enforces authentication and
  authorization on every request.

## Theme

The light/dark/System preference is saved in `localStorage`, and an inline `<head>` script
applies it before first paint. This keeps every page statically prerendered: reading a
cookie on the server would make the root layout dynamic. Details in
[design-system.md](design-system.md#themes).

## Data flow

```
View (features/*) ──useResource──▶ service (lib/services/*) ──▶ apiRequest (lib/api/http.js) ──▶ BBEW API
                                         │
                                         └── mock implementation (lib/mock/*) when NEXT_PUBLIC_API_MODE=mock
```

- `useResource(fetcher, deps)` returns `{ data, error, loading, reload, setData }`.
  `deps` must be primitives. `setData` is for optimistic updates.
- `usePagedResource(fetchPage, deps)` adds cursor paging on top: `items`, `hasMore`,
  `loadMore()`, `setItems()`. Services return `{ items, nextCursor }`.
- Mock services share one mutable store (`lib/mock/store.js`), so cross-module effects
  match the API (approving a Trade application turns its account into a Trade account).
- Mutations are optimistic where safe (reorder, status move, delete-with-undo) and roll
  back with a toast on failure.
- Deletes go through the undo toast (`useToast().undoable`): the API call happens only
  when the undo window closes.

## Errors

- All API failures are `ApiError { code, message, status, details }`.
- `errorMessage(error)` turns backend codes into user copy; `fieldErrors(error)` maps
  `VALIDATION_ERROR` details to form fields.
- `ApiNotAvailableError` (live mode, module not built) renders as an explanatory empty
  state via `<ErrorState>`.
- Route-level crashes fall to `src/app/(admin)/error.js`.

## Responsive layout

Mobile first. Below `lg` (1024px): sticky top bar with morphing menu button, slide-in
drawer (swipe left to close) and a 5-slot bottom nav (4 primary screens + More). From `lg`:
fixed 264px black sidebar (collapsible to a 76px icon rail, remembered per device and
applied before first paint) and a sticky 72px top bar (sidebar toggle, breadcrumb, Ctrl/⌘K page search, theme toggle,
account menu). Dialogs are bottom sheets on phones and centred panels on desktop.
Details in [design-system.md](design-system.md).

## Conventions

- `'use client'` only where needed (views, interactive components, providers).
- Imports use the `@/` alias for anything outside the current folder.
- Money: `formatMoney(decimalString)`; never add or multiply money in the UI.
- Dates: `formatDate`/`formatDateTime` (en-GB, Europe/London).
- Enum values are displayed with `humanize()` and coloured with `<StatusBadge>`; colour is
  always paired with text.
- No gradients. Shadows only through the elevation tokens (see design-system.md).
