# 0008: Live customer, Trade and staff modules

- **Status:** Accepted (scope and data choices made by the project owner)
- **Date:** 2026-12-16

## Context

Backend Phases 1b–1d shipped roles, permissions, staff invitations, customer accounts and
Trade application review. The panel still ran those screens on provisional mock data, and
it had no screens for staff or roles. The owner asked to complete the remaining work and
chose to build all of it.

## Decision

- **Live services** for customers, Trade applications, staff and roles, with the
  backend's paths and bodies. The mock implementations use the **same shapes and rules**,
  and share one store so cross-module effects match the API.
- **Data matches the real API** (owner's choice): the mock-only customer fields (email,
  lifetime value, last order) and the sort chips were removed. They return when orders
  exist.
- **Permissions:** `GET /admin/me/access` is loaded with the session. Navigation, pages
  and buttons hide what the user can't do. Owners can do everything. This is UX only.
- **Trade board** keeps drag-and-drop but follows the API's decision rules. Every
  decision has a message to the customer and an internal note. Without the approve
  permission the board is read-only.
- **Paging:** the paged lists use **Load more** (no totals in the API). Each board column
  pages on its own.
- **Role editor:** ticking an action ticks View for the same area, and unticking View
  clears the area (from Stitch screen 83). Permissions the editor doesn't hold are
  disabled, because the API refuses them.
- **Deletes and removals** (roles, role grants, account members) use the undo toast like
  other deletes.
- New routes: `/staff`, `/roles` and `/accept-invitation` (the backend's invitation
  emails link to it).

## Consequences

- Live mode is the normal way to run the panel against the backend; mock mode stays for
  products, orders, approvals and the dashboard, and for demos.
- Template roles have no permissions until BBEW decides (open question 2).
- Lists show only loaded items; counts in column headers aren't totals (open question 14).
