# Design system

**Sources:**

- **Layout:** the Stitch designs in `docs/designs/` (one folder per screen, plus
  `bbew_admin_portal_design_system.md`). They are **layout references**: match them, but
  keep the existing animations, behaviour and accessibility.
- **Colours and fonts:** the client's style guide, `docs/BBEW_Website_Style_Guide.pdf`
  (from the client's designer, adopted 2026-12-16). It is written for the customer site,
  so the admin takes its palette, fonts and type scale (H2–H6, body, caption, form label,
  button; nothing smaller than 14px), but **not** its heavier weights (600–700) or its
  large marketing H1s. Page titles use H2 at its 390px size (32/33). Where the
  Stitch designs and the guide disagree on colour or font, the guide wins.

Both are light only; the dark theme is derived. Every colour, radius, shadow and font
comes from tokens in `src/app/globals.css`, never raw values in components.

## Rules

1. **No gradients. Shadows only from the elevation tokens:** `shadow-card` (content
   cards, the sign-in card), `shadow-pop` (menus, toasts, popovers) and `shadow-modal`
   (dialogs, the mobile drawer). Never raw `shadow-*` values. Borders (`border-border`) and
   surface steps still do most of the work.
2. **Yellow is a fill, not a text colour.** `bg-primary` with `text-primary-fg` (black) on
   it. For brand-coloured text or icons use `text-primary-ink` (dark gold in light, yellow
   in dark). Keep about 90% of the UI neutral; status colours are for status only.
3. **Weights 400 and 500 only** (`font-normal`, `font-medium`). The fonts are loaded at
   those weights, so anything heavier would be synthesised.
4. **Mobile first.** Write base classes for a 360px phone, then add `sm:`, `md:`, `lg:` and
   `xl:`. Test at 360, 390, 768, 1024 and 1440 px wide.
5. **Touch targets** are at least 44×44px on touch screens (`Button size="md"` is 44px tall).
6. **Text sizes come from the style guide's type scale** (owner's instruction, 21/12/2026):
   `text-body` 16 for body text, table cells and inputs (so iOS doesn't zoom in),
   `text-caption` 16 for muted helper text, `text-meta` 14 for pills, badges, table headers
   and meta lines. Nothing smaller than 14px; no Tailwind `text-xs`/`text-sm` or `text-[…]`.
7. **Colour is never the only signal.** Status badges carry text, errors carry an icon and
   a message, and charts have a table version.
8. **Focus is always visible:** a 2px `--focus` outline (the guide's `#375FC1` blue in
   light, a lighter `#86A3EE` in dark). Text fields show a focus-blue border plus a soft
   blue ring.

## Tokens

Colour tokens are defined twice in `src/app/globals.css`: once for light
(`:root, [data-theme='light']`) and once for dark (`[data-theme='dark']`). Shape, type and
layout tokens are defined once in `:root`. All of them are mapped to Tailwind utilities
through `@theme inline`. **Every colour token needs a value in both themes.**

| Token | Utility | Use |
| ----- | ------- | --- |
| `--bg` | `bg-bg` | App background |
| `--surface`, `--surface-2`, `--surface-3` | `bg-surface…` | Cards; hover and pressed fills; tracks |
| `--border`, `--border-strong` | `border-border…` | Dividers and outlines; secondary buttons and inputs |
| `--fg`, `--fg-muted`, `--fg-subtle` | `text-fg`, `text-muted`, `text-subtle` | Text |
| `--primary`, `--primary-press`, `--primary-fg`, `--primary-soft` | `bg-primary` … | Primary yellow `#FFCE20` fill, its lighter hover `#FFDB54`, `#191A18` text on it, selected fills (the guide's warm panel `#FBF3E4`) |
| `--primary-ink` | `text-primary-ink` | Brand-coloured text and icons (links, active tabs, the primary badge) |
| `--primary-border` | `border-primary-border` | Outline of yellow-tinted (`bg-primary-soft`) cards, e.g. the lead KPI card |
| `--sidebar` | `bg-sidebar` | The `#191A18` sidebar and mobile drawer |
| `--focus` | `outline-focus` | Keyboard focus outline |
| `--elev-card`, `--elev-pop`, `--elev-modal` | `shadow-card`, `shadow-pop`, `shadow-modal` | Elevation, with stronger values in dark |
| `--success`, `--warning`, `--danger`, `--info` (+ `-soft`) | `text-success`, `bg-success-soft` … | Status only, never decoration |
| `--danger-fg` | `text-danger-fg` | Text on a solid danger fill (white in light, near-black in dark) |
| `--overlay` | `bg-overlay` | Backdrop behind the drawer and dialogs |
| `--chart-1` | `bg-chart-1` | Single-series chart marks (Apple blue), validated separately per theme |
| `--radius-sm/--radius-nav/--radius/--radius-lg/--radius-xl/--radius-2xl` | `rounded-sm/nav/md/lg/xl/2xl` | 8 (tooltips, badges) / 10 (sidebar items) / 12 (buttons, inputs) / 18 (cards) / 20 (toasts, drawers) / 24 (modals) px |
| `--font-body` | `font-sans` | Archivo: UI text, tables, forms, buttons |
| `--font-display` | `font-display` | Fraunces: page titles and section headings; `h1`–`h3` use it by default |
| `--font-numeric` | `font-numeric` | Poppins: KPI values and money summaries only. Add `tabular-nums` |
| `--text-title` | `text-title` | Page titles (Fraunces): the guide's H2 at 390px, 32/33, on every screen |
| `--text-h3` … `--text-h6` | `text-h3` … `text-h6` | Guide H3 18/20 → 23/26 (KPI figures), H4 17/23 → 18/24 (dialog titles, subheadings), H5 16/22 (panel and group titles), H6 14/20 |
| `--text-body`, `--text-caption` | `text-body`, `text-caption` | Guide body text (16/23), e.g. inputs; card captions and page descriptions (16/21) |
| `--text-label`, `--text-button` | `text-label`, `text-button` | Form labels (17/24); buttons at every size and the closed `Select` box (16/20) |
| `--text-meta` | `text-meta` | Pills, badges, counts, table headers, dates and other meta lines: 14/20, the guide's smallest size (H6) |
| `--font-document` | `font-document` | Cambria (Georgia fallback): printable invoices, quotations, credit notes |
| `--topbar-h`, `--desktop-topbar-h`, `--bottomnav-h`, `--sidebar-w`, `--sidebar-rail-w` | used in `calc()` | Shell dimensions: 56 / 72 / 64 / 264 px; `--sidebar-w` becomes the 76px rail width when the sidebar is collapsed |

Text pairs are checked against WCAG AA (4.5:1) in both themes.

| Pair | Light | Dark |
| ---- | ----- | ---- |
| `fg` on `surface` / `bg` | 17.5 / 15.7:1 | 15.2 / 16.8:1 |
| `fg-muted` on `surface` / `bg` / `surface-2` | 6.4 / 5.7 / 5.4:1 | 8.2 / 9 / 7.3:1 |
| `fg-subtle` on `surface` / `bg` / `surface-2` | 5.8 / 5.2 / 4.9:1 | 5.5 / 6.1 / 4.9:1 |
| `primary-fg` on `primary` / hover | 11.7 / 12.9:1 | 11.7 / 12.9:1 |
| `primary-ink` on `surface` / `primary-soft` | 6.3 / 5.7:1 | 11.4 / 10.1:1 |
| `focus` on `surface` / `bg` (3:1) | 5.9 / 5.3:1 | 6.8 / 7.5:1 (7.1:1 on the sidebar) |
| `danger-fg` on `danger` | 5.9:1 | 6.5:1 |
| status colour on its `-soft` | ≥ 5:1 | ≥ 5.9:1 |
| `chart-1` on `surface` (graphics, 3:1) | 4:1 | 6.1:1 |

Recheck these whenever the palette changes. Use `text-subtle` on `surface`, `bg` or
`surface-2`; in the dark theme never on `surface-3` (4.3:1).

Charts have their own token (`--chart-1`) because yellow is too light for marks on white.

### Fonts

Archivo, Fraunces and Poppins are loaded with `next/font/google` in `src/app/layout.js`
(weights 400 and 500, each exposed as a CSS variable such as `--font-archivo`). Archivo
and Fraunces come from the style guide; Poppins stays for numbers by choice.
`globals.css` builds `--font-body`, `--font-display` and `--font-numeric` from those
variables. Cambria is a system font with a Georgia fallback.

### Themes

Light, dark and "System" (follows the device) are supported. The style guide and the
Stitch designs are light only; the dark palette uses warm dark greys built from the
guide's `#191A18`, with the same yellow and a lighter focus blue.

| Piece | Where | What it does |
| ----- | ----- | ------------ |
| Inline script | `themeScript` in `src/lib/theme/constants.js`, rendered in `<head>` by `app/layout.js` | Before the first paint: reads `localStorage['bbew-admin-theme']`, resolves `system` with `prefers-color-scheme`, sets `data-theme` on `<html>` and the `theme-color` meta tag. This is what stops a light flash for dark users. |
| Store | `src/lib/theme/theme.js` | `useTheme()` returns `{ preference, resolved, setTheme }`. `setTheme(pref, { origin })` saves the choice and updates `<html>`. |
| `ThemeSync` | Mounted in `app/providers.js` | Re-applies the theme after hydration (React's dev remount clears `<html>` attributes), follows OS changes while on System, and syncs other tabs. |
| `ThemeToggle` | Mobile top bar, desktop top bar beside the account menu (not on the sign-in screens) | Switches between light and dark and saves an explicit choice. |
| Appearance tab | Settings → Appearance | Light / Dark / System radio cards with live previews. |

Rules:

- Style per theme with tokens. If something truly differs, use `[data-theme='dark']` in
  CSS or the `dark:` variant. Never branch on `useTheme()` for anything visible before
  hydration: on the server and during hydration, `useTheme()` reports
  `{ system, light }`.
- Any element can render in a fixed theme by setting its own `data-theme`. The sidebar
  and mobile drawer use `data-theme="dark"` so they stay black in both themes, and the
  Settings previews do the same. The theme toggle icon is keyed on `<html>` only
  (`[data-theme='dark']:root`), so it is not fooled by the always-dark sidebar. Don't use `dark:` utilities inside such a preview, because the variant
  matches the `<html>` attribute, not the nearest one.
- To make the dark theme the default, change the fallback in `themeScript` and in
  `readPreference`.
- The choice is per device. If the backend adds user preferences, save it there too and
  keep `localStorage` for the first paint.

## Layout

| Breakpoint | Shell |
| ---------- | ----- |
| below `lg` (< 1024px) | Sticky top bar (56px), a drawer that you can swipe left to close, and a bottom nav (64px) with 4 primary screens and More. Content gets `pb-safe-nav`. |
| `lg` and up | Fixed 264px `#191A18` sidebar (Stitch screen 16: brand at the top, grouped navigation with a sliding yellow highlight, account at the bottom) and a sticky 72px top bar (sidebar toggle, breadcrumb, page search, theme toggle, account menu). No bottom nav. The sidebar collapses to a 76px icon rail (screen 18): the "B" tile, icon-only links with tooltips and the avatar. |

**Collapsed sidebar.** The top-bar button, left of the breadcrumb, toggles it. The choice
is saved per device (`localStorage['bbew-admin-sidebar']`) and, like the theme, applied
before the first paint by an inline `<head>` script (`sidebarScript` in
`src/lib/sidebar/constants.js`) as `data-sidebar="collapsed"` on `<html>`. Everything
visible is CSS: `--sidebar-w` switches to `--sidebar-rail-w`, the `rail:` variant styles
the sidebar (only the element marked `data-rail`, so the mobile drawer that shares
`NavList` is never affected), and `sidebar-collapsed:` styles things elsewhere (the
toggle's icon). `useSidebar()` (`src/lib/sidebar/sidebar.js`) is for behaviour only:
`aria-expanded`, labels and link tooltips. `SidebarSync` in the admin shell re-applies the
attribute after hydration and follows other tabs.

**Page search:** the top-bar field, the mobile search button and Ctrl/⌘K open a "Go to"
palette (`CommandPalette`) that filters the navigation; Enter opens the first match.

In mock mode, a 32px "Mock data" strip (`MockDataStrip`) sits at the top of the content
area. It sticks just under the mobile top bar, or under the desktop top bar from `lg`, and also
shows above the sign-in screens. It renders nothing in live mode.

- Page content is capped at `max-w-6xl` and padded `px-4 sm:px-6 lg:px-8`.
- Lists are single-column on phones. Cards go to 2 columns from `xl` where it helps
  (Customers).
- Wide content (order lines, the trade board) scrolls sideways inside its own
  `relative overflow-x-auto` box. **Always add `relative`** so absolutely positioned
  children (such as `sr-only` text) can't widen the page.
- Grids use `grid-cols-1` rather than leaving columns implicit, so long text can't stretch
  a column.
- Safe areas: `viewport-fit=cover`, and the bottom nav pads by
  `env(safe-area-inset-bottom)`.

## Components (`src/components/ui`)

| Component | Notes |
| --------- | ----- |
| `Button` | Archivo, 16px at every size (`sm` is only shorter). Primary is yellow with dark text and turns lighter (`#FFDB54`) on hover. Flat press: no shadow or lip; scales from 1.00 to 0.96 while pressed and back to 1.00 on release (pointer or keyboard). Variants `primary`, `secondary`, `danger` and `ghost`; sizes `sm` (36px), `md` (44px), `lg` (52px) and `icon`. Supports `loading`, `icon`, `iconRight`, `href` and `fullWidth`. |
| `MagneticButton` | Wraps any child. Follows the pointer within a small radius, on fine pointers only. |
| `ExpandingButton` | Icon-only at rest; the label slides out on hover or focus. Collapsed, it keeps an `aria-label`. |
| `Tabs` | Pill or underline style, with a sliding indicator. Arrow keys, Home and End move between tabs, and an optional count shows on each. |
| `SlidePanels` | Content slides in the direction of travel. |
| `NumberCounter` | Counts up to a new value; screen readers get the final value only. |
| `KpiGrid`, `KpiCard` | The KPI row at the top of a screen (ADR 0010). Cards take `value(data)`, `format`, `caption(data)`, `captionTone`, `badge(data)` and a `tone`: `default` (white), `accent` (yellow tint) or `signature` (black, rendered with `data-theme="dark"`). `onSelect` makes a card a button (a toggle when `selected` is given), `href` a link; both show an arrow. `data` undefined shows skeletons; `null`, a `null` value or `ApiNotAvailableError` shows "—" with "Not available yet". 2 columns on phones, then 4 (`columns={4}`) or 3 → 6 (`columns={6}`). `initialCount` hides the rest behind "Show all N figures". |
| `MorphIcon` | `IconSwap` (cross-fade and rotate), `MenuMorphIcon` (hamburger ↔ close) and `SortArrowIcon`. |
| `ExpandableCard` | A header button with `aria-expanded`; the body animates its height. |
| `Badge`, `StatusBadge` | `StatusBadge` maps each backend enum to a tone and a readable label. |
| `TextField`, `TextArea`, `SelectField` | Label, hint and error, wired up with `aria-describedby`. Password fields get a show/hide toggle. `SelectField` wraps `Select` with a label (`hideLabel` keeps it for screen readers only). |
| `Select` | The panel's dropdown (no native selects). Desktop: a list under the field (`shadow-pop`, opens like the account menu, flips above when there's no room). Phones: a bottom sheet titled with the label. A select-only combobox: focus stays on the button; arrows, Home/End, Page Up/Down, Enter, Space, Escape and type-to-find work. Options can be `disabled` (placeholders) and carry `depth` (indented trees). `size="sm"` for compact rows. `onChange` gets `{ target: { value } }`, like a native select. Escape closes only the list inside a `Dialog`, and presses on the list don't reach draggable cards or clickable rows. |
| `ChipPicker` | Multi-select: chosen values as removable chips plus an "Add…" `Select`. |
| `Dialog` | A bottom sheet on phones (drag down to close) and a centred panel on desktop. Traps focus, closes on Escape, and locks scrolling. `size="lg"` (672px) for detail panels and editors. |
| `Skeleton`, `ListSkeleton`, `EmptyState`, `ErrorState`, `LoadMore` | Loading, empty and error states. `ErrorState` explains `ApiNotAvailableError`. `LoadMore` sits under a cursor-paginated list. |
| `Spinner` | |

Feedback (`src/components/feedback/ToastProvider.js`):

- `toast({ title, description, tone })`
- `undoable({ title, onCommit, onUndo, duration })`: see [animations.md](animations.md).

## Copy

- Use British English ("colour", "cancelled", "authorise").
- Buttons are verbs ("Approve", "Save password"). Avoid "OK" and "Submit".
- Errors say what happened and what to do next. Never show raw error codes.
- Money: `£1,234.56`, with VAT stated (`inc VAT` or `ex VAT`).
