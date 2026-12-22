# 0006: Light and dark themes

- **Status:** Accepted (requested by the project owner); palette values provisional
- **Date:** 2026-12-12

## Context

The owner asked for a light/dark theme button. The app is statically prerendered with
Cache Components, and the theme must be right on first paint, with no flash.

## Decision

- Three preferences: `light`, `dark` and `system`. The default is `system`, which falls
  back to light when the device has no preference.
- The preference is stored in `localStorage` on each device. An inline `<head>` script
  sets `data-theme` on `<html>` before first paint, following the Next.js
  "preventing flash before hydration" guide.
- We don't store the theme in a cookie read on the server. Reading cookies in the root
  layout would make every route dynamic.
- Dark colours are a second set of values for the same tokens, chosen and contrast-checked
  step by step rather than inverted. Charts get their own `--chart-1` token.
- The header toggle switches between light and dark. "System" is chosen in
  Settings → Appearance.
- The switch is shown as a circular reveal using the View Transitions API, and is instant
  when the API is missing or reduced motion is on.

## Consequences

- A new device starts on the device setting until the user chooses.
- Components must not branch on `useTheme()` for anything visible before hydration.
  Use CSS on `[data-theme]` instead.
- Every new colour token needs a light and a dark value.
