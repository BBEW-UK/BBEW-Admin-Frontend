<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## BBEW Admin panel: project rules

Read `README.md` and `docs/architecture.md` before changing code.

- **JavaScript only** (no TypeScript). Next.js App Router, Tailwind v4, `motion/react` and
  dnd-kit.
- **Design:** follow the Stitch designs in `docs/designs/` for layout and look (they are
  references: keep the existing animations and behaviour). No gradients. Shadows only
  through the elevation tokens (`shadow-card`, `shadow-pop`, `shadow-modal`), never raw
  `shadow-*` values. Use only the token utilities from `src/app/globals.css` (no raw hex
  values in components). Follow the client's review `docs/BBEW_Admin_Review.pdf` (ADR 0016):
  Fraunces Bold (`font-display`) for page titles, `h2` section headings (`text-section`),
  figures and money (`text-amount`); Archivo for everything else at 450 (body) and 650
  (`font-semibold`, labels, buttons), which come from the `text-*` roles. Never `font-medium`
  or other weights. Oak page (`bg-bg`), white cards and top bar (`bg-surface`), white form
  fields (`bg-field`), blue links (`text-link`).
- **Light and dark themes:** every colour token needs a value in both the light and the
  `[data-theme='dark']` block. Style per theme with tokens, `dark:` or `[data-theme]` in
  CSS; never branch on `useTheme()` for anything visible before hydration (see
  `docs/design-system.md#themes`).
- **Mobile first:** base classes are for phones; add `sm:`, `lg:` and so on for larger
  screens. Touch targets must be at least 44px. Wide content scrolls inside a
  `relative overflow-x-auto` box.
- **Auth:** cookies and CSRF only, handled through `src/lib/api/http.js`. Never store
  tokens in `localStorage` or cookies from JavaScript. Admin pages wrap their view in
  `<AdminPage>`. Layouts must always render `{children}` (needed for Cache Components
  validation).
- **Data:** screens get data only through `src/lib/services/*`. Module data is mocked
  until the backend ships it (`NEXT_PUBLIC_API_MODE`). Money arrives as decimal strings;
  format it, never calculate with it. Order, payment and fulfilment statuses stay
  separate, as do account type, account status, trade application status and credit
  status.
- **Rendering:** no `Date.now()`, `Math.random()` or `window` during render. Transient UI
  must reset in a `useLayoutEffect` cleanup (because of Activity).
- **motion 15.0.2 bug:** don't put `layout` on small controls inside list items that can
  leave (see `docs/known-issues.md`).
- **Don't modify BBEW-Backend from this repo.** Record backend needs in
  `docs/backend-review.md` or `docs/open-questions.md`.
- Before finishing, run `pnpm lint` and `pnpm build`.
