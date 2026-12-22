# 0002: Client-side session with page-level guards

- **Status:** Accepted
- **Date:** 2026-12-11

## Context

- The backend's browser auth uses HTTP-only cookies set **on the API host**, plus a
  CSRF token returned in the response body.
- The Next.js server on the panel's host can't read those cookies.
- `cacheComponents` is on, and instant-navigation validation fails if a layout withholds
  `{children}` or suspends above them.

## Decision

- All authenticated calls are made from the browser with `credentials: 'include'`.
- The CSRF token is held only in memory, and refreshed from `GET /auth/admin/session` on
  load.
- `AdminShell` (the layout) always renders its children. Each page wraps its view in
  `<AdminPage>`, which shows a skeleton while loading, redirects to `/login?next=` when
  signed out, and renders the view when signed in.
- No middleware or proxy-based auth. The server would have no cookie to inspect.

## Consequences

- Pages prerender as static shells. Data appears after the session check, roughly one
  round trip.
- The guards are UX only; the API remains the security boundary.
- The panel and API must share a parent domain in production (`SameSite=Lax` cookies).
