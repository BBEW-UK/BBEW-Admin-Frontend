# 0017: Client change list: bulk work, trends, news and campaigns, main-admin control

- **Status:** Requested by the project owner. The points under "Choices to confirm" are
  ours and can change.
- **Date:** 2026-12-28

## Decision

**Requested by the owner**

- **Customers:** select several accounts to suspend, reactivate or close them with one
  reason. No "Add customer" or "Add trade account" buttons. An account is *dormant* when it
  is 15% past its own usual gap between orders; nothing is restricted.
- **Price lists:** a custom list can be removed only after it is deactivated. Price check
  shows Trade and Retail side by side.
- **Orders:** only orders created by an admin can be edited, and they carry a "Created by
  admin" badge. Marking a collection as collected
  completes the order; the customer confirming it too was dropped by the owner on 2026-12-28.
- **Amounts:** K and M suffixes on cards and tables (`formatMoneyShort`, `formatIntegerShort`).
- **Products:** top 5 products and categories, an overview of selected products, images
  wherever products are listed, bulk sponsor, discount and VAT on/off, tag colours,
  sub-products from the same category, and a preview of the customer page.
- **Categories:** revenue, trend, product count and subcategory count.
- **Imports:** everything except the rows with problems can be uploaded at once.
- **Invoices:** tabs are All, Customer, Trade, Guest, Retail and Draft. Drafts can be
  approved in bulk.
- **Revenue:** charts by category and product. Revenue entries are gone.
- **News and blogs** are separate sections. News has no categories; publishing it emails its
  subscribers. **Email campaigns** go to chosen or grouped accounts.
- **Approval queue:** sub-admins' changes only, with bulk approve and reject.
- **Staff:** only the Owner adds staff and sets passwords. Nobody is invited.
- **Roles:** sub-admins never see or set the Roles, Approval queue and Staff permissions.
- **Removed:** temporary access, restricted ranges in catalogue setup, logo and favicon
  settings, "Invite or assign" for sub-admins, and the product settings' defaults card.
- **Settings:** collection stores can be added, edited, closed and removed.
- **Dashboard:** period totals and the Trade / Retail split come after the KPI cards.

**Choices to confirm** (open questions 39–44)

- Amounts shorten from £1,000. Documents, price fields and breakdowns stay exact, and a short
  amount has the exact one as its tooltip.
- Dormancy needs an active account with at least two orders, because one order shows no habit.
- The approval queue takes prices, discounts, products and refunds.
- The "Customer" invoice tab means every account holder (Trade and Retail), not guests.
- Campaigns always skip people who unsubscribed.
- The dashboard totals moved out of the chart card, so they are not shown twice. They still
  follow the chart's period.
- A price list used by a group or account can't be deactivated until they are moved.

**Percentages (added 2026-12-28).** The owner asked for none that the API does not send, so
changes against the previous period, shares, completion and SLA rates were removed. See
[design-system.md](../design-system.md#percentages).

## Consequences

- Almost all of this runs on mock data only. `docs/backend-review.md` lists what the API needs.
- The storefront needs matching work: sub-products, tag colours, a sponsored label, confirming
  a collection, news subscriptions, and separate `/blog` and `/news` paths.
- `Dialog` only closes itself on unmount if it was open. Before, changing a dialog's `key`
  while opening it closed the new one.
