---
name: "BBEW Admin Portal Design System"
description: "Apple macOS-inspired enterprise design system for BBEW's UK B2B and B2C administration portal, pairing Fraunces display, Inter functional, Poppins numerical/interactive, and Cambria document typography (weights 400 and 500 only) with a Luxury Black (#111111) sidebar, Pure White (#FFFFFF) and Workspace (#FAFAFA) canvas, Signature Yellow (#FFD600) brand accent, and restrained Apple semantic colours."
---

## Overview

BBEW Admin Portal is an enterprise commerce administration interface built for UK-based B2B and B2C operations, inspired by Apple macOS and native MacBook applications. It pairs a **Luxury Black (`#111111`) sidebar** with a predominantly **Pure White (`#FFFFFF`) and Workspace (`#FAFAFA`)** canvas, **Signature Yellow (`#FFD600`)** brand highlights, and restrained semantic accents (**Information Blue `#007AFF`**, **Success Green `#34C759`**, **Critical Red `#FF3B30`**, **Warning Amber `#FF9500`**, **Muted Purple `#AF52DE`**, and **Neutral Grey `#8E8E93`**).

**Do's and Don'ts:**
- **Do** keep the sidebar in Luxury Black (`#111111`) with white navigation text, soft grey secondary labels, restrained yellow `#FFD600` active highlights, independent navigation scroll (`100dvh`), and a non-overlapping bottom administrator profile card.
- **Do** use only **400 (Regular)** and **500 (Medium)** font weights throughout the entire interface—never `600`, `700`, `800`, or `900`.
- **Do** use the four-font system strictly by role: **Fraunces** for main page/dashboard headings (`24px`) and section headings (`18px`); **Inter** for sidebar (`13px`/`12px`), tables (`13px`), forms (`13px`), filters, and technical specs; **Poppins** for KPI headings & values (`17–18px`), financial summaries, and buttons (`13px`); **Cambria** (with serif fallback) for printable A4 invoices, quotations, credit notes, and reports.
- **Do** keep ~90% of the interface visually neutral (black, white, subtle grey), using functional colours only for small status dots, priority indicators, charts, and verified tracking routes.
- **Do** use UK English spelling throughout (`authorised`, `catalogue`, `organisation`, `cancelled`).
- **Don't** use colourful financial amounts, colourful KPI headings, decorative sparklines inside KPI cards, sharp rectangular boxes, or fabricated GPS/analytics data.

## Colors

```yaml
colors:
  primary: "#FFD600"
  on-primary: "#111111"
  premium-black: "#111111"
  sidebar-black: "#111111"
  surface: "#FFFFFF"
  dashboard-bg: "#FAFAFA"
  surface-secondary: "#F5F5F7"
  on-surface: "#111111"
  on-surface-secondary: "#636366"
  border: "#E5E5E7"
  accent-blue: "#007AFF"
  success: "#34C759"
  error: "#FF3B30"
  accent-purple: "#AF52DE"
  warning: "#FF9500"
  neutral-grey: "#8E8E93"
```

## Typography

- **Fraunces** (`400`, `500`): Main page titles & dashboard welcome headings (`24px`), section headings (`18px`).
- **Inter** (`400`, `500`): Sidebar navigation (`13px`/`12–13px`), tables (`12–13px`), forms & inputs (`13px`), filters, conversations, technical specifications (`12px` supporting text).
- **Poppins** (`400`, `500`): KPI headings & numerical values (`17–18px`), financial summaries, buttons (`13px`), chart labels (`12px`, `tabular-nums`).
- **Cambria** (`Georgia, serif` fallback, `400`, `500`): Printable A4 invoices, quotations, credit notes, receipts, delivery notes, and formal commercial terms.

## Shapes & Elevation

- Cards, KPI cards, charts & maps: `18px` continuous rounded corners (`rounded-card`), `1px` `#E5E5E7` hairline borders, subtle ambient shadows.
- Small info cards, dropdown menus & notifications: `14px` (`rounded-sm-card`); Large content cards & drawers: `20px` (`rounded-xl`); Table containers & floating toolbars: `16px` (`rounded-lg`).
- Buttons, inputs, search, filters, dropdown controls & image previews: `12px` (`rounded-control`); Sidebar items: `10px` (`rounded`); Tooltips & status indicators: `8px` (`rounded-sm`) or capsule (`rounded-full`).
- Modals: Frosted-glass (`bg-surface/95 backdrop-blur-xl`), `24px` (`rounded-modal`); Confirmation popups: `22px` (`rounded-popup`).
