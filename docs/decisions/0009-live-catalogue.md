# 0009: Live catalogue

- **Status:** Accepted (scope and layout choices made by the project owner)
- **Date:** 2026-12-17

## Context

Backend Phase 2 shipped the catalogue (BBEW-Backend `docs/api/catalogue.md`, ADR 0006):
products with specifications, images, documents and links; categories, brands, tags,
specifications and restricted ranges; bulk edits, CSV export, staged CSV imports and a
report of failed searches. The panel's Products screen ran on provisional mock data with
prices and stock. The owner asked to integrate it and chose to build all of it.

## Decision

- **Scope:** everything the catalogue API supports, in one pass.
- **No prices, stock or variants** (owner's choice). Designs 69 and 70 show them, but the
  API has none; they return with the pricing and inventory phases. The old mock product
  list (with prices and stock) survives only to feed the mocked orders and dashboard.
- **Navigation** (owner's choice): under "Commerce & catalogue", Products, Categories,
  Catalogue setup (tabs: Brands, Tags, Specifications, Restricted ranges) and Imports
  (tabs: CSV imports, Searches with no results). All need `catalogue:VIEW`; actions check
  `catalogue:EDIT`, `PUBLISH`, `DELETE`, `EXPORT` and `catalogue_imports:SUBMIT` /
  `APPROVE`.
- **Product editor is a full page** (owner's choice, design 70) with numbered sections
  and a sticky side panel for status, save and publish. It lives at `/products/new` and
  `/products/edit?id=…` (and the import review at `/imports/review?id=…`): a `[id]`
  segment would stop the shell prerendering under Cache Components (architecture.md).
- **Saving:** the editor sends only changed fields with `expectedVersion`; a conflict
  offers a reload instead of overwriting. Media and link changes save at once and the
  editor follows the version bump they cause.
- **Deleting a product** is offered only for never-published drafts (the API's rule);
  everything else is archived. The list deletes with the undo toast; the editor asks for
  confirmation, because it leaves the page.
- **Imports:** "approve all" actions repeat the API's 500-row decision call until no rows
  of that kind are left, and are confirmed first. Approving writes to the catalogue at
  once.
- **Mock mode** implements the same rules (SKU/slug uniqueness, depth and cycle checks,
  publish problems, version conflicts, in-use deletes, staged imports) so demos behave
  like the API. Uploaded files are kept as in-memory blob URLs.

## Consequences

- No sort control on Products (newest first only; open question 18).
- Thumbnails load full-size images until the backend adds resizing.
- Download names for CSVs are made in the panel (CORS hides `Content-Disposition`).
- Open catalogue decisions from the backend are tracked as open question 16.
