# Design system

**Sources:**

- **Layout:** the Stitch designs in `docs/designs/` (one folder per screen, plus
  `bbew_admin_portal_design_system.md`). They are **layout references**: match them, but
  keep the existing animations, behaviour and accessibility.
- **Colours and fonts:** the client's admin review, `docs/BBEW_Admin_Review.pdf` (ADR 0016,
  26/12/2026). It replaces the website style guide's rules for the admin where they differ
  (ADR 0013). Where the Stitch designs and the review disagree, the review wins.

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
3. **Two fonts, three weights.** Fraunces 700 for page titles, section headings (`h2`),
   figures and money: `h1` and `h2` have the font already, elsewhere add `font-display`.
   Archivo 450 for text and 650 for emphasis, labels, headings from `h3` down and buttons.
   Weights come with the type role; for emphasis in running text use `font-semibold` (650).
   No other weight utilities exist, so never write `font-medium`.
4. **Mobile first.** Write base classes for a 360px phone, then add `sm:`, `md:`, `lg:` and
   `xl:`. Test at 360, 390, 768, 1024 and 1440 px wide.
5. **Touch targets** are at least 44×44px on touch screens (`Button size="md"` is 44px tall).
6. **Text sizes come from the type scale** (owner's instruction, 21/12/2026):
   `text-body` 16 for body text, table cells and inputs (so iOS doesn't zoom in),
   `text-caption` 16 for muted helper text, `text-meta` 14 for pills, badges, table headers
   and meta lines. Nothing smaller than 14px; no Tailwind `text-xs`/`text-sm` or `text-[…]`.
7. **Colour is never the only signal.** Status badges carry a dot and text, errors carry an icon and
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
| `--bg` | `bg-bg` | Oak `#F4F3ED`: the page and the sign-in screen |
| `--surface`, `--surface-2`, `--surface-3` | `bg-surface…` | White: cards, tables, dialogs, menus, toasts, the top bar and bottom nav; one and two warm steps darker for hover and pressed fills, icon tiles and tracks |
| `--field` | `bg-field` | Form fields and the selected segment of pill tabs: white with a `border-strong` outline in light, the page colour in dark |
| `--border`, `--border-strong` | `border-border…` | Dividers and outlines; secondary buttons and inputs |
| `--fg`, `--fg-muted`, `--fg-subtle` | `text-fg`, `text-muted`, `text-subtle` | Text |
| `--primary`, `--primary-press`, `--primary-fg`, `--primary-soft` | `bg-primary` … | Primary yellow `#FFCE20` fill, its lighter hover `#FFDB54`, `#191A18` text on it, selected fills `#FFF1CC` |
| `--primary-ink` | `text-primary-ink` | Brand-coloured text and icons (active tabs, the primary badge) |
| `--link` | `text-link` | Links, checkboxes and other interactive text: blue `#375FC1`, lighter in dark |
| `--primary-border` | `border-primary-border` | Outline of yellow-tinted (`bg-primary-soft`) cards, e.g. the lead KPI card |
| `--sidebar` | `bg-sidebar` | The `#191A18` sidebar and mobile drawer |
| `--focus` | `outline-focus` | Keyboard focus outline |
| `--elev-card`, `--elev-pop`, `--elev-modal` | `shadow-card`, `shadow-pop`, `shadow-modal` | Elevation, with stronger values in dark |
| `--success`, `--warning`, `--danger`, `--info` (+ `-soft`) | `text-success`, `bg-success-soft` … | Status, with a label and a dot. `info` is the review's blue, and `info-soft` also marks selected information |
| `--danger-fg` | `text-danger-fg` | Text on a solid danger fill (white in light, near-black in dark) |
| `--overlay` | `bg-overlay` | Backdrop behind the drawer and dialogs |
| `--chart-1` | `bg-chart-1` | Single-series chart marks (the review's blue), validated separately per theme |
| `--radius-sm/--radius-nav/--radius/--radius-lg/--radius-xl/--radius-2xl` | `rounded-sm/nav/md/lg/xl/2xl` | 8 (tooltips, badges) / 10 (sidebar items) / 12 (buttons, inputs) / 18 (cards) / 20 (toasts, drawers) / 24 (modals) px |
| `--font-body` | `font-sans` | Archivo: UI text, tables, forms, buttons |
| `--font-display` | `font-display` | Fraunces Bold: page titles and section headings (`h1` and `h2` by default), figures and money (add `tabular-nums`) |
| `--text-display`, `--text-title` | `text-display`, `text-title` | Fraunces 700: the dashboard greeting 32 → 47px; page titles 30 → 45px |
| `--text-kpi-5`, `--text-kpi-6` | `text-kpi-5`, `text-kpi-6` | KPI values in rows of five or six, set by `KpiGrid` so they match the size in a row of four |
| `--text-figure`, `--text-kpi` | `text-figure`, `text-kpi` | Fraunces 700 (add `font-display`): highlighted statistics 28 → 38px; KPI card values at 15% of the card's width (each `KpiCard` is an `@container`), 20 → 40px, so cards of one row share one size. `text-kpi-compact` (14.5%, 24 → 34px on phones, 42px on wide screens) is for `compact` cards |
| `--text-section`, `--text-amount` | `text-section`, `text-amount` | Fraunces 700: panel, dialog and section headings 20 → 25px; money and counts in tables 17 → 19px (add `font-display`; `money()` in `components/screens/cells.js` does it) |
| `--text-h4` … `--text-h6` | `text-h4` … `text-h6` | Archivo 650: subheadings 17 → 18px, group titles 16px, small headings 14px |
| `--text-body`, `--text-caption` | `text-body`, `text-caption` | Archivo 450, 16px: body text and inputs; muted helper text |
| `--text-label`, `--text-button` | `text-label`, `text-button` | Archivo 650, 16px |
| `--text-meta` | `text-meta` | Pills, badges, counts, table headers, dates and other meta lines: 14/20, the guide's smallest size (H6) |
| `--font-document` | `font-document` | Cambria (Georgia fallback): printable invoices, quotations, credit notes |
| `--topbar-h`, `--desktop-topbar-h`, `--bottomnav-h`, `--sidebar-w`, `--sidebar-rail-w` | used in `calc()` | Shell dimensions: 56 / 80 / 64 / 264 px; `--sidebar-w` becomes the 76px rail width when the sidebar is collapsed |

Text pairs are checked against WCAG AA (4.5:1) in both themes.

| Pair | Light | Dark |
| ---- | ----- | ---- |
| `fg` on `surface` / `bg` | 17.5 / 15.7:1 | 15.2 / 16.8:1 |
| `fg-muted` on `surface` / `bg` / `surface-2` | 6.4 / 5.7 / 5.6:1 | 8.2 / 9 / 7.2:1 |
| `fg-subtle` on `surface` / `bg` / `surface-2` | 5.8 / 5.2 / 5.1:1 | 5.5 / 6.1 / 4.9:1 |
| `primary-fg` on `primary` / hover | 11.7 / 12.9:1 | 11.7 / 12.9:1 |
| `primary-ink` on `surface` / `primary-soft` | 7 / 6.3:1 | 11.4 / 10.1:1 |
| `link` on `surface` / `bg` | 5.9 / 5.3:1 | 8.3 / 9.1:1 |
| status text (`success`, `warning`, `danger`, `info`) on `surface` / `surface-2` | ≥ 5.9 / ≥ 5.2:1 | ≥ 6 / ≥ 5.3:1 |
| `focus` on `surface` / `bg` (3:1) | 5.9 / 5.3:1 | 6.8 / 7.5:1 (7.1:1 on the sidebar) |
| `danger-fg` on `danger` | 7.1:1 | 6.5:1 |
| status colour on its `-soft` | ≥ 5:1 | ≥ 5.9:1 |
| `chart-1` on `surface` (graphics, 3:1) | 5.9:1 | 6.8:1 |

Recheck these whenever the palette changes. Use `text-subtle` on `surface`, `bg` or
`surface-2`; in the dark theme never on `surface-3` (4.3:1). Status text never sits on
`surface-3` (success and warning drop below 4.5:1 there in light).

Charts have their own token (`--chart-1`) because yellow is too light for marks on white.

### Fonts

Archivo and Fraunces are loaded as **variable fonts** with `next/font/google` in
`src/app/layout.js`, each exposed as a CSS variable such as `--font-archivo`. Fraunces also
loads its optical-size axis, so large titles get its display cut. `globals.css` builds
`--font-body` and `--font-display` from those variables. Cambria is a system font with a
Georgia fallback.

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
| `lg` and up | Fixed 264px `#191A18` sidebar (Stitch screen 16: brand at the top, grouped navigation with a sliding yellow highlight, account at the bottom) and a sticky 80px top bar (sidebar toggle, breadcrumb, page search, theme toggle, notifications, account menu). No bottom nav. The sidebar collapses to a 76px icon rail (screen 18): the B mark, icon-only links with tooltips and the avatar. |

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

- Page content is capped at `max-w-7xl` and padded `px-4 sm:px-6 lg:px-8`.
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
| `MagneticButton` | Wraps any child. Follows the pointer within a small radius, on fine pointers only. `fullWidth` fills its container. |
| `ExpandingButton` | Icon-only at rest; the label slides out on hover or focus. Collapsed, it keeps an `aria-label`. |
| `Tabs` | Pill or underline style (yellow line and count), with a sliding indicator. Arrow keys, Home and End move between tabs, and an optional count shows on each. A tab can carry an `icon` and, when it stands for a status, a `tone` (`success`, `warning`, `danger`, `neutral`): a coloured dot before the label and a tinted count (Customers' account status tabs). |
| `SlidePanels` | Content slides in the direction of travel. |
| `NumberCounter` | Counts up to a new value; screen readers get the final value only. |
| `KpiGrid`, `KpiCard` | The KPI row at the top of a screen (ADR 0010). Cards take `value(data)`, `format`, `caption(data)`, `captionTone`, `badge(data)` a `tone`: `default` (white) or `highlight` (yellow, one per row at most), and optionally `icon`, `iconTone` and `spark` (small trend line). `compact` on the grid gives one-line cards. Values use `text-kpi`. `onSelect` makes a card a button (a toggle when `selected` is given), `href` a link; both show an arrow. `data` undefined shows skeletons; `null`, a `null` value or `ApiNotAvailableError` shows "—" with "Not available yet". 2 columns on phones, then 4 (`columns={4}`) or 3 → 6 (`columns={6}`), or 3 → 2 beside a wide card from `xl` (`columns={2}`, the dashboard). `large` uses the bigger `text-kpi-lg` figures (Staff). Money and counts are shortened (£12.3k) with the exact value as a tooltip. `flush` drops the bottom margin when a parent grid spaces it. `initialCount` hides the rest behind "Show all N figures". |
| `SeriesChart`, `Sparkline`, `MeterList` | Blue charts (`components/ui/Charts.js`). `SeriesChart` takes `points: [{ label, value, display? }]` and `type` `column` or `line` (flat tint, no gradient). Hover shows a figure and a press keeps it; the chart is one tab stop with arrow keys, Home and End, and has a hidden table for screen readers. |
| `Pagination` | Page numbers under a list, arrows and "Page 1 of 8" on phones. Use it with `usePages` (whole list loaded) or `useCursorPages` (cursor API) from `lib/hooks/usePages.js`; 10 rows per page. |
| `ProgressSteps` | Horizontal progress through fixed stages (order detail): green ticks, a 50px yellow current marker with a two-second ring, grey for the rest, red where a cancelled order stopped. On phones only the current and next stage are named, so it never scrolls. |
| `Avatar` | Initials in one of six soft colours (`--avatar-1` to `--avatar-6`), picked from the id, so a customer keeps their colour. Decorative: always beside the name. |
| `ViewToggle` | List or cards switch (Customers). |
| `MorphIcon` | `IconSwap` (cross-fade and rotate), `MenuMorphIcon` (hamburger ↔ close) and `SortArrowIcon`. |
| `ExpandableCard` | A header button with `aria-expanded`; the body animates its height. |
| `Checkbox` | The `.checkbox` class: 20px box, 6px corners, blue when ticked, a dash when partly selected. `boxed` adds a bordered row. |
| `SplitBar` | Two shares of a whole as one bar (Trade / Retail). |
| `Badge`, `StatusBadge` | `StatusBadge` maps each backend enum to a tone and a readable label. `wrap` lets a long badge break onto two lines (KPI cards on phones). |
| `Timeline` | Vertical steps: done (green tick), current (32px yellow marker with a pulsing, expanding ring and a "Current" tag; see [animations.md](animations.md)), upcoming (hollow). Histories: order activity, refunds, returns, fulfilment. |
| `TextField`, `TextArea`, `SelectField` | Label, hint and error, wired up with `aria-describedby`. Password fields get a show/hide toggle. `SelectField` wraps `Select` with a label (`hideLabel` keeps it for screen readers only). |
| `Select` | The panel's dropdown (no native selects). Desktop: a list under the field (`shadow-pop`, opens like the account menu, flips above when there's no room). Phones: a bottom sheet titled with the label. A select-only combobox: focus stays on the button; arrows, Home/End, Page Up/Down, Enter, Space, Escape and type-to-find work. Options can be `disabled` (placeholders) and carry `depth` (indented trees). `size="sm"` for compact rows. `onChange` gets `{ target: { value } }`, like a native select. Escape closes only the list inside a `Dialog`, and presses on the list don't reach draggable cards or clickable rows. |
| `ChipPicker` | Multi-select: chosen values as removable chips plus an "Add…" `Select`. |
| `Dialog` | A bottom sheet on phones (drag down to close) and a centred panel on desktop. Traps focus, closes on Escape, and locks scrolling. `size="lg"` (672px) for detail panels and editors. |
| `Skeleton`, `ListSkeleton`, `EmptyState`, `ErrorState`, `LoadMore` | Loading, empty and error states. `ErrorState` explains `ApiNotAvailableError`. `LoadMore` is only for work queues (import review, Trade applications board); lists use `Pagination`. |
| `Spinner` | |

Feedback (`src/components/feedback/ToastProvider.js`):

- `toast({ title, description, tone })`
- `undoable({ title, onCommit, onUndo, duration })`: see [animations.md](animations.md).

## Copy

- Use British English ("colour", "cancelled", "authorise").
- Buttons are verbs ("Approve", "Save password"). Avoid "OK" and "Submit".
- Errors say what happened and what to do next. Never show raw error codes.
- Money: `£1,234.56`, with VAT stated (`inc VAT` or `ex VAT`).

## Percentages

Show a percentage only when it is a value of its own (a VAT rate, a discount) or the API
sends it (`marginPercent` in the margin report). No "vs last 30 days", share-of-total, rate
or SLA percentages: the API has none, so they would be empty once live. The one worked-out
split is the dashboard's Trade / Retail bar, from the sales report's `byAccountType`; it hides
when there is no figure.
