# 0011: Live orders, quotes, baskets, inventory and pricing

- **Status:** Accepted (scope, statuses and "not available" handling chosen by the project
  owner; the provisional choices below are open questions 23–29)
- **Date:** 2026-12-20

## Context

BBEW-Backend shipped checkout and staff orders (`docs/api/orders.md`), quotes
(`quotes.md`), the cart with the abandoned-basket report (`cart.md`), inventory
(`inventory.md`) and pricing with promotions (`pricing.md`). The admin screens for them
were built from the Stitch designs on mock data (build plan, 19 Dec), with statuses taken
from the designs. The owner asked to connect them all, follow the API's statuses, and keep
design features the API lacks working in mock mode only.

## Decision

- **Scope:** Orders (list, detail, confirm, fulfilment steps, dispatch, cancel, notes,
  delivery charge), Quotes (list, detail, start, send versions, messages, cancel),
  abandoned Baskets, Inventory (warehouses, stock, adjustments, transfers, incoming,
  low-stock levels, movements) and Pricing (price lists and breaks, customer groups,
  account price lists, agreed prices, promotions, price check). Customer 360 activity reads
  orders and quotes.
- **Statuses follow the API** (owner's choice). Orders keep order status (Placed,
  Confirmed, Completed, Cancelled), fulfilment status and payment status separate; tabs
  are order statuses and fulfilment has its own column, filter and stepper. Quotes use
  Requested, Sent, Revision requested, Accepted, Declined, Cancelled, Converted, and
  Expired (worked out from `validUntil`). Price sources use the API's names. The mock data
  was changed to the same statuses so both modes behave alike.
- **No API, no live feature** (owner's choice): staff order create and edit (47, 48),
  payments on orders, guest orders and baskets, quote drafts, percentage discounts,
  discount approval, quote emails and staff conversion, basket details and recovery
  emails, alert acknowledgement and the customer pricing list (27) keep working on mock
  data and say "Not available yet" in live mode.
- **Money is never added up in the panel.** Totals the API does not give (order value
  KPIs, basket values, quote values, spend and balances) show "—" in live mode.
- **Navigation** checks the API's permissions: `orders:VIEW`, `quotes:VIEW`,
  `carts:VIEW`, `inventory:VIEW` and `pricing:VIEW`. The delivery charge needs
  `orders_settings:EDIT`. Other actions rely on the API's 403 for now.
- **Lists** read up to 500 rows (`collectPages`) and filter tabs the API cannot filter
  (effective quote status, customer type, payment status) on the loaded rows.

## Consequences

- Carrier and tracking number go into the fulfilment note when dispatching; the API has
  no fields for them (backend-review.md).
- Extending a quote's validity sends a new version with the same lines.
- Stock alerts are the products whose status is low or out of stock; there are no alert
  records to acknowledge.
- Live account pickers show names without codes (the accounts API has none).
- Tested against a test backend on `bbew_test` (20 Dec 2026 seed: two products, two
  warehouses, two customers, orders, quotes, a price list, a group and promotions).
