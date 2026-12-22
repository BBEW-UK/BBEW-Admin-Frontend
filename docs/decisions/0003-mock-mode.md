# 0003: Mock mode behind an environment flag

- **Status:** Accepted (chosen by the project owner)
- **Date:** 2026-12-11

## Context

- The backend currently refuses every admin sign-in (`DenyAllAdminAccessPolicy`) until
  Phase 1b.
- Only the auth endpoints exist; the catalogue, orders, accounts, approvals and reporting
  modules don't yet.

## Decision

- `NEXT_PUBLIC_API_MODE=mock` swaps in a fake auth session (kept in `sessionStorage`)
  and deterministic in-memory data.
- `live` (the default) uses the real API.
- Each module service is defined with `defineService({ module, phase, mock, live })`. In
  live mode, a service without a `live` implementation throws `ApiNotAvailableError`,
  which the UI shows as "API not available yet (Phase N)".
- A "Mock data" strip is always visible at the top of the screen in mock mode.

## Consequences

- Screens can be designed and reviewed now. The data shapes are guesses, listed in
  `docs/modules.md`, and will need adjusting.
- The backend is untouched.
- Mock mode must never be on in a production build. Check `NEXT_PUBLIC_API_MODE` in the
  deployment configuration.
