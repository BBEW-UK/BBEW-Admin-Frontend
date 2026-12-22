# 0012: Dynamic specification fields and the product spreadsheet

- **Status:** Accepted (scope, per-category fields, blank-cell rule and delete with
  confirmation chosen by the project owner; the provisional choices below are open
  question 31)
- **Date:** 2026-12-20

## Context

The client's product workbook (`BBEW_Product_Headings_Specs_Reviewed_Dictionaries_Attributes.xlsx`,
see [product-data-dictionary.md](../product-data-dictionary.md)) has one column per product
field. The client wants those columns to be fields the admin manages: add new ones, edit
existing ones and delete any, with the change applying to the bulk-upload spreadsheet too.
Products come in through the spreadsheet or the product form. A blank field shows as N/A to
staff and is not shown to customers at all.

The backend already models this for technical specifications: an `Attribute` (code, name,
type, unit, options), assigned per category (`CategoryAttribute`) with one value per
product (`ProductAttributeValue`), and the importer reads `spec:<code>` columns.

## Decision

- **Only specifications are dynamic** (owner's choice). Core columns (SKU, name, brand,
  categories, status, visibility, selling unit, order quantities, VAT, SEO and so on) stay
  fixed, because ordering, pricing, stock and search depend on them. Specifications are
  managed under Catalogue setup → Specifications (`/catalogue-setup?tab=specifications`).
- **Per category** (owner's choice): a specification applies to the categories it is
  assigned to, as today. The product form shows the fields of the product's categories.
- **Spreadsheet = fixed columns + one column per specification.**
  - The admin offers an Excel (.xlsx) template and a CSV template. Both are built from the
    API's template, with specification columns headed by the bare code (`ip_rating`)
    instead of `spec:ip_rating`, so the client's own headings work. Adding, renaming or
    deleting a specification changes the next template.
  - Uploads accept .xlsx (first sheet with a SKU column) or .csv. The browser reads the
    file, finds the header row (the first of the first 20 rows with a SKU column), maps
    each heading to a fixed column, a known alias, `spec:<code>`, a specification code or
    a specification name (ignoring case, spaces and punctuation), and sends the backend a
    CSV with only the recognised columns. Unrecognised headings are listed back as
    ignored. Two headings for the same field stop the upload with the column letters.
  - No new package: `src/lib/zip.js` reads ZIP entries with the browser's
    `DecompressionStream` and writes stored (uncompressed) entries;
    `src/lib/spreadsheet.js` parses and writes the sheet XML.
- **N/A rule.**
  - Admin: a blank specification shows as N/A on the product form (empty choice "N/A",
    placeholder N/A on text and number fields) and in the import review.
  - Storefront: a blank specification is not shown, not even as N/A
    (`BBEW-User-Frontend/docs/product-data.md`).
  - Spreadsheet: **a blank cell leaves the value unchanged** (owner's choice), so a
    partial sheet can't wipe data. Typing **N/A** (any case or spacing) clears the value;
    the admin turns it into the backend's `[clear]` before upload.
- **Delete with confirmation** (owner's choice). The dialog loads the specification's
  usage and lists what goes: its spreadsheet column and form field, its category rules
  and filters, and its product values. When anything uses it, the admin types its name to
  enable the delete button.
  - Mock mode removes the category rules and values, then the specification.
  - Live mode: the API deletes only unused specifications (409 `IN_USE`). The admin first
    takes it off each category that lists it (`PUT /categories/:id/attributes` without
    it), then deletes it. **Values on products can't be removed in bulk yet**, so if any
    product has a value the delete is refused with the workaround: export, put N/A in the
    column, import and approve, then delete. A backend force delete is requested in
    `backend-review.md`.

## Provisional choices (open question 31)

1. Template headings use the bare specification code; uploads also match names.
2. The Excel template is generated in the browser from the API's CSV template.
3. The header row is found automatically (first row with a SKU column in rows 1–20).
4. Unrecognised columns are dropped before upload and listed in the toast.
5. In live mode, deleting a specification that products have values for is blocked until
   the backend can delete it with its values.
6. The typed name is required only when the specification is in use.

## Consequences

- The client's workbook still can't be uploaded as it is: it has `brand_name` twice
  (columns F and BT), and most of its 351 specification headings don't exist as
  specifications yet. Once the Attribute Library is loaded as specifications
  (backend doc, plan step), their codes match the headings.
- Old `.xls` files are refused with a message to save as .xlsx or CSV.
- Large workbooks are read in the browser; the client's 16-row, 565-column sheet reads
  instantly. Very large files (tens of thousands of rows) may be slow on phones.
