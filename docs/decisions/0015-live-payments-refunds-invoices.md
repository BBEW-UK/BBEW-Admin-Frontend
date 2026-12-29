# 0015: Live payments, refunds, invoices and credit notes

- **Status:** Accepted for scope (the rules of [0011](0011-live-orders-quotes-inventory-pricing.md) applied to
  backend Phase 6). The choices marked *(provisional)* are Claude's own and are open
  questions 34–38.
- **Date:** 2026-12-25

## Context

BBEW-Backend Phase 6 shipped payments, refunds, invoices and credit notes
(`docs/api/payments.md`, `invoices.md`, ADR 0010), and changed orders: only a paid order
can be confirmed, orders carry a refund status, and orders can be exported. The admin
screens for them ran on mock data shaped by the Stitch designs.

## Decision

- **Scope:** `/payments`, `/payments/receipt`, `/orders/payments`, `/refunds`,
  `/invoices`, `/credit-notes`, and the payment parts of `/orders`.
- **Statuses follow the API.** Payments: Pending, Succeeded, Failed, Cancelled, Amount
  mismatch, Duplicate. Refunds: Pending, Succeeded, Failed. An order's payment status and
  refund status are separate. Mock data uses the same values; Trade terms (Invoiced,
  Overdue) and refund approval exist in the mock only.
- **Documents are automatic.** The API issues the invoice when an order is paid and the
  credit note when a refund succeeds. Live screens read, download (PDF), email again and
  export them. Manual invoices, drafts, voiding, recorded payments and hand-written credit
  notes are mock only.
- **Refunds move money at once.** The API has no approval step, so the live screen asks
  for confirmation and says it cannot be undone. Staff choose whole units and the delivery
  charge; the server works out the amount. Custom amounts are mock only.
- **No double refunds.** Each refund request has an `Idempotency-Key`
  (`useIdempotencyKey`) that stays the same while the request is unchanged, so a retry
  after a lost answer returns the first refund.
- **Held payments** (wrong amount or paid twice) have one *Held* tab and are refunded
  whole from the payment's drawer *(provisional)*.
- **Reconciliation** (totals per provider, failed provider events, what needs attention)
  is on `/payments`; no design covers it *(provisional)*.
- **Refund numbers:** the API has none, so the panel shows `R-` and the last eight
  characters of the id *(provisional)*.
- **Money is never added up in the panel.** With more than one active provider, "Collected"
  and "Refunded" show "—", because the API gives totals per provider only.
- **Permissions:** pages need `payments:VIEW`, `invoices:VIEW` or `refunds:CREATE`; the
  refund, sync, email and export buttons check their own permission.

## Consequences

- Payments and refunds carry no customer name or invoice number, so the panel looks them
  up from the orders and invoices lists (cached for 60 seconds). Older records may show
  "—" (backend-review.md).
- Live documents print the seller stored on the invoice. The sample company details can no
  longer appear on a live receipt or quotation.
- Cancelling a paid order does not refund it; the order page says so and links to Refunds.
- Checked on 25 Dec 2026 against a test backend on `bbew_test` with the FAKE provider:
  partial, full, held, pending and declined refunds, a retry after a lost answer, a double
  click, PDFs, emails, exports and a role without payment access. Stripe and PayPal
  themselves were not exercised.
