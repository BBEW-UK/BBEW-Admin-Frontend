# Product data dictionary (BBEW product workbook)

Source: [`BBEW_Product_Headings_Specs_Reviewed_Dictionaries_Attributes.xlsx`](BBEW_Product_Headings_Specs_Reviewed_Dictionaries_Attributes.xlsx)
(received 20 Dec 2026; copies in `BBEW-User-Frontend/docs` and `BBEW-Backend/docs`).

This is the context file for the product data the client plans to load. It explains what
the workbook contains, how it compares with what the backend and this panel already
support, and what is still to decide. The storefront's view is in
`BBEW-User-Frontend/docs/product-data.md`, the backend's gap list in
`BBEW-Backend/docs/product-data-dictionary.md`.

## What the workbook is

BBEW's **product import template** (`Sheet1`: one header row of 418 column names in five
sections, no products yet) plus a **review of that template** added by a data reviewer:
a dictionary for every column, a library of specifications per product category, lists of
allowed values, recommended extra fields, a list of problems, and data rules to agree with
the developers before the first live import.

It is a planning and agreement document, not product data. Nothing in it is ready to
import as it stands.

| Sheet | Rows | What it holds | What it is for |
| ----- | ---- | ------------- | -------------- |
| Sheet1 | 418 columns | The original template: section row + heading row | The client's data-entry layout. Kept unchanged until the importer mapping is agreed |
| Read Me | 10 | What each sheet is and how to use it | Orientation |
| Field Dictionary | 418 | One row per template column: column letter, section, original heading, **canonical key**, label, definition, data type, unit, requirement, allowed-value set, owner, customer-facing, recommendation, review status | The glossary and the **mapping table** from template headings to clean field keys |
| Attribute Library | 558 | Reusable specifications: 328 from the template, 205 proposed, 25 future (EV and solar). Each has group, applicable categories, type, unit, allowed values, example, filterable and variant flags, priority, validation notes | The specification catalogue per product category |
| Controlled Values | 860 values in 106 sets | Drop-down vocabularies (units of sale, colours, materials, IP ratings, RCD types, trip curves, lamp technology, document types, statuses…) | Option lists for specifications and fields |
| Recommended Additions | 88 | Fields the template lacks (supplier, packaging, logistics, compliance, content, SEO, returns, data governance), each with a suggested destination table | Product-master growth plan |
| Review & Gaps | 85 | Findings (52 high priority): 15 exact duplicate columns, near-duplicates, 14 unclear columns, pricing, stock, assets, compliance, import design | The fix list before a live upload |
| Category Coverage | 25 | One row per specification block of the template (cables, consumer units, lighting, PPE, power tools…): column range, priority gaps, clean-up notes | Order of work for category specifications |
| Developer Notes | 22 | Recommended data model and importer behaviour | Hand-over to the website developer |
| Research Sources | 5 | Screwfix and GS1 pages used as benchmarks | Background only |
| Data Standards | 30 | Rules `STD-001`–`STD-030` (identifiers, units, packaging, VAT, price precedence, stock, blank cells, evidence, confidentiality, audit) | The **importer contract** to sign off |

### The template's five sections (`Sheet1`)

| Section | Columns | Contents |
| ------- | ------- | -------- |
| Product Details | A–Q (17) | id, name, SKU, GTIN/UPC/EAN/ISBN, MPN, brand, category + 3 subcategories, short and long description, unit, stock quantity, 3 tags |
| Product Pricing Conditions | R–AL (21) | cost and landed cost, retail and trade price ex VAT, tax class, sale price and dates, hide price, trade only, customer-group visibility, order multiples, 3 bulk tiers (min qty, unit price, discount %) |
| Product Assets | AM–AS (7) | 5 image URLs, video URL, brand logo |
| Other Product Condition | AT–BO (22) | low-stock threshold, visibility, status, grouped products, 11 sub-product columns, parent SKU, related / upsell / cross-sell / bundle / compatible SKUs, allow backorders |
| Product Specifications | BP–PB (351) | weight and dimensions (inches), then 24 category blocks of technical fields |

## How it maps onto what exists today

✅ supported · 🟨 partly · ❌ missing (backend need, see the backend file)

| Workbook topic | Today (backend API, this panel) | |
| -------------- | ------------------------------- | - |
| SKU as the key, one row per sellable SKU (STD-001, 004) | Product `sku`, unique ignoring case; importer matches on SKU | ✅ |
| Categories with IDs and a hierarchy (STD-005) | Category tree (3 levels, slugs); importer takes one `primary_category` slug + `categories` list, not category + 3 subcategory names | 🟨 |
| Specifications per category, required/filterable per category (STD-006) | Specifications (`TEXT`, `NUMBER`, `BOOLEAN`, `OPTION` with options, unit) assigned to categories with *required* and *filterable* flags; values stored one row per product and specification | ✅ |
| Variant-defining and customer-visible flags | None | ❌ |
| Several values per specification (protocols, compatibility), ranges (min–max) | One value per specification; ranges are two specifications | ❌ (open question 16) |
| Unknown vs not applicable vs blank (STD-017) | Import: blank leaves unchanged, `[clear]` removes; no "unknown" / "not applicable" states | 🟨 |
| Value source and verified date (STD-020, 030) | None | ❌ |
| GTIN and identifier type (STD-003) | None (MPN only) | ❌ |
| Sales unit, order multiples, min/max qty (STD-015) | `sellingUnit` (6 values: EACH, METRE, ROLL, DRUM, BOX, PACK), min, increment, max | 🟨 (workbook's SalesUOM has 27) |
| Product vs package dimensions, packaging levels (STD-009, 010) | None; weight and size would have to be specifications | ❌ |
| Retail / trade price, bulk tiers, price precedence (STD-013, 014) | Retail and Trade price lists with any number of quantity breaks; custom lists, groups, agreed prices; fixed precedence (agreed > account list > group list > Trade > Retail) | ✅ |
| Tier discount % next to tier price | Breaks are fixed unit prices only | 🟨 (the workbook itself says pick one) |
| Sale price with dates | Promotions (fixed price or % off, by product, brand or category, with dates) | ✅ via promotions |
| hide_price | None | ❌ |
| trade_only / customer-group visibility | Visibility `PUBLIC`, `TRADE_ONLY`, `TRADE_HIDDEN`, `RESTRICTED` (restricted ranges are per account, not per customer group) | 🟨 |
| cost / landed cost, kept private (STD-024) | Product cost behind `pricing_costs:VIEW/EDIT`, never on storefront responses; no landed cost | 🟨 |
| VAT basis and currency explicit (STD-011, 012) | All prices ex VAT in GBP; `vatRate` per product | ✅ |
| Stock per warehouse, on hand / reserved / available / incoming (STD-016) | Per-warehouse on hand and incoming; available = on hand (nothing reserved); low-stock levels | 🟨 |
| allow_backorders | Checkout refuses insufficient stock | ❌ |
| Images, video, documents as rows with alt text and order (STD-022) | Images (alt text, order) and documents (datasheet, manual, certificate, other) uploaded per product; no import from URLs, no video | 🟨 |
| Relationships (sub-products, parent, related, upsell, cross-sell, bundle, compatible) | Relations `ACCESSORY`, `ALTERNATIVE`, `RELATED`, `SUB_PRODUCT`; no parent/variant, bundle quantity, upsell or compatibility | 🟨 |
| Supplier sources, compliance evidence, lifecycle, returns class | None | ❌ |
| Import batch, upsert, row errors, audit (STD-025) | Staged CSV imports: preview per row (create / update / unchanged / invalid, before → after), approval, rejection, audit | ✅ |
| Wide 418-column template as the import file | **Rejected today:** `brand_name` appears twice (F and BT) and the importer refuses a column that appears twice. Without that, it reads fixed columns + `spec:<code>` and ignores the rest, so the specification headings (`cable_code`, `ip_rating`…), `long_description`, tags, prices, stock and images would be dropped; `category` expects a slug, not a name | ❌ needs a mapping |

## What this means for the admin panel

**Built (20 Dec 2026, [ADR 0012](decisions/0012-dynamic-specification-fields.md)):** the
workbook's specification columns are managed fields. Under Catalogue setup →
Specifications the admin adds, renames and deletes them (delete asks for the name when in
use), and each one is a column in the Excel/CSV template. Uploads accept .xlsx or .csv,
match headings by code or name, and treat a blank cell as "leave unchanged" and `N/A` as
"clear". A blank specification shows as N/A in the admin and is hidden on the storefront.
Core columns stay fixed.

The rest waits until the client and the developers agree the items below. When they do:

- **Catalogue setup → Specifications:** the Attribute Library becomes the seed list.
  Each row's `canonical_field_key` → specification code, `display_label` → name,
  `unit_or_format` → unit, `data_type` → type, its Controlled Values set → options.
  Category assignment and *required* / *filterable* come from `applicable_categories`
  and Category Coverage. Variant and customer-visible flags need new fields (backend).
- **Product editor:** new fields if the backend adds them (GTIN, packaging, supplier,
  compliance evidence, lifecycle); "Unknown" and "Not applicable" choices on specification
  inputs; never show cost to users without `pricing_costs:VIEW` (already the rule).
- **Imports:** the review screen already shows per-row changes and errors. If the
  importer accepts the template's headings through an alias map, the "ignored columns"
  list on upload is where unmapped headings show up.
- **Pricing and inventory:** the workbook's price and stock columns belong to the price
  lists and the stock screens, not to the product. A product import would either split
  into the existing price CSV and stock CSV, or the backend would route those columns.

## Decisions needed (from the client and the developers)

These are tracked as open question 30 in [open-questions.md](open-questions.md).

1. **Import format.** Keep the wide 418-column sheet and map headings to codes (an alias
   per Field Dictionary row), or move to the long format the workbook recommends
   (`SKU, attribute_key, value, unit`) with separate price, stock, asset and relationship
   files?
2. **The 15 exact duplicate and ~14 unclear headings** (Review & Gaps): which survive and
   what they mean (`lamp_pife`, `integrity`, `way`, `resistant_type`, `with_wifi_extended`,
   `modular_of_grid`, `max._overall_drop`, `pta_shank_type`…).
3. **Units:** template dimensions are inches; the workbook recommends metric storage (mm,
   kg). Which unit is canonical per specification?
4. **Blank / unknown / not applicable** semantics for imports (STD-017).
5. **Which proposed attributes and additions are in scope** for launch (205 proposed
   specifications, 88 additions; 38 additions marked High).
6. **Sources of truth:** which system owns SKU, stock and cost (the notes mention the
   EQX/ERP), and whether the website imports or syncs from it.
7. **Pricing columns:** tier price or tier discount %; what `hide_price` does; whether
   customer-group visibility means restricted ranges for groups.
8. **Variants:** whether parent/child SKUs and variant selectors are needed at launch.
