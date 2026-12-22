# Known issues

## motion 15.0.2: layout projection crash

**Symptom:** `TypeError: Cannot read properties of undefined (reading 'x')` thrown from
`isCorrecting` / `repaints` in motion's projection code.

**Cause:** motion bug. When a parent leaves inside `AnimatePresence`, a descendant with
`layout` whose projection delta has just been reset by `measure()` is still counted as
repainting. It happened on desktop when you deleted a product while hovering its
expanding Delete button.

**Workaround in place:**

- `ExpandingButton` has no `layout` prop; its width comes from the animated label.
- Toast items have no `layout` prop.
- The Products list uses `AnimatePresence initial={false}` without `mode="popLayout"`.

**Rule until fixed:** don't put `layout` on small controls inside list items that can
leave.

**Options:** pin `motion@14.14.0` (that code path doesn't exist there), patch the package
with `pnpm patch`, or wait for an upstream fix. Not decided yet, see
[open-questions.md](open-questions.md) #13.

## Screens have not been clicked through in a browser against the live API

The live services were checked against a real backend (see
[backend-review.md](backend-review.md)), and the screens build, lint and prerender. Click
through Customers, Trade applications, Staff, Roles, Products, Categories, Catalogue
setup and Imports once against a local backend before release, especially drag-and-drop
decisions, document downloads, image and logo uploads, CSV export and import review.

## Session timeout isn't shown in the UI

An admin session lasts 12 hours. When it ends, the next request fails to refresh and the
user is sent to the sign-in page. There's no warning shown beforehand.
