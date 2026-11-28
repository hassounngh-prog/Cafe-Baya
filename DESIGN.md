---
version: 1.0.0
name: Café Operations Design System
description: Cross-surface design rules for the Owner dashboard and Worker Android app.
status: normative
license: MIT
source_inspiration: awesome-design-md/design-md/oura/DESIGN.md
---

# Café Operations Design System

## 1. Overview

This is the single design reference for the two product surfaces:

- the remote **Owner** dashboard (React 19, Astryx 0.7.17)
- the **Worker** Android app (Kotlin, offline-first)

It defines tokens, component behaviour, states and a consistency contract. It describes design rules only; it does not restyle code in this pass.

Authority:

- Names follow `GLOSSARY.md`. Never replace a canonical term with an `_Avoid_` synonym.
- Surface and state decisions follow `docs/adr/0007-owner-dashboard-pages-and-session.md` and `docs/adr/0008-dashboard-loading-and-state-model.md`.
- If this file conflicts with an ADR, the ADR wins until both are updated.

Visual seed: the warm-paper, earth-tone language from `design-md/oura/DESIGN.md` in the VoltAgent `awesome-design-md` library (MIT, 2026). We abstract the palette relationships; we do **not** use Oura's brand name, marks, or proprietary fonts (`Editorial New`, `AkkuratLL`). Type comes from the installed Astryx theme.

## 2. Visual theme and atmosphere

Clean warm ops: calm, high-contrast, low-noise.

- Warm paper canvas, white or near-white surfaces, ink-dark primary text.
- One accent reserved for the decisive action. Earth tones are supporting accents only.
- Flat cards with hairline borders. Elevation is for layering (popovers, Toasts, mobile nav), not decoration.
- Generous but compact spacing: information is scannable, never sparse or crowded.
- No gradients, no decorative imagery, no animated illustrations.

Accessibility floor: WCAG AA contrast for text, 44px/44dp minimum touch targets, visible focus, and reduced-motion behaviour inherited from Astryx.

## 3. Colour tokens

Colour roles are semantic. Never choose a colour by its appearance alone; choose the role it plays.

### 3.1 Core semantic tokens

| Token | Light | Dark | Role |
|---|---|---|---|
| `--color-background-body` | `#f7f1e8` | `#1b1b1b` | Page canvas |
| `--color-background-surface` | `#ffffff` | `#262626` | Raised surface, popover, Toast |
| `--color-background-card` | `#ffffff` | `#1b1b1b` | Card background |
| `--color-accent` | `#6b443d` | `#ddaa61` | Decisive action, active nav, selected state |
| `--color-on-accent` | `#ffffff` | `#1c1b1a` | Text/icon on accent |
| `--color-text-primary` | `#1c1b1a` | `#f7f1e8` | Headings, values, primary labels |
| `--color-text-secondary` | `#4a4741` | `#a8a5a0` | Supporting copy, metadata |
| `--color-text-disabled` | `#838280` | `#525252` | Disabled text |
| `--color-border` | `#e1dcd3` | `#ffffff1A` | Hairline separators |
| `--color-border-emphasized` | `#cccac7` | `#525252` | Input borders, emphasized dividers |
| `--color-success` | `#198100` | `#64af4c` | Confirmed success |
| `--color-warning` | `#ffce2f` | `#ffce2f` | Attention, nearest-shift notice |
| `--color-error` | `#c9303a` | `#ff705d` | Validation failure, action failure |
| `--color-info` | `#0074e2` | `#6d9cfe` | Informational notice |
| `--color-skeleton` | `#d4d4d4` | `#525252` | First-load skeleton blocks |

Light values for canvas, ink, stone, clay, gold-soft, hairline, silver, ash and mute are from the Oura analysis. Dark values are warm complements chosen for this system; status colours (success, warning, error, info) and the skeleton value come from the installed Astryx neutral theme. Do not replace them with ad-hoc hex values.

### 3.2 Supporting earth accents

Use only for non-semantic decoration such as `Category` chips or quiet KPI accents. Never use them to encode money, stock status or role by colour alone.

| Token | Value | Name |
|---|---|---|
| `--color-espresso` | `#39221e` | Espresso |
| `--color-gold` | `#af751b` | Gold |
| `--color-ochre` | `#bc924c` | Ochre |
| `--color-forest` | `#224228` | Forest |
| `--color-olive` | `#5c6f5d` | Olive |
| `--color-sage` | `#849671` | Sage |
| `--color-sage-pale` | `#ced4b8` | Sage pale |

### 3.3 Platform mapping

Dashboard tokens map to Astryx CSS custom properties with the same names. Where a role above is not yet an Astryx token, define it through `defineTheme`/local tokens — never inline in a component file.

Android mirrors the same roles as resources:

- `values/colors.xml`: `canvas`, `surface`, `card`, `accent`, `on_accent`, `text_primary`, `text_secondary`, `text_disabled`, `border`, `border_emphasized`, `success`, `warning`, `error`, `info`, `skeleton`.
- `values-night/colors.xml`: same names, dark values from the table above.

No literal colour values in Kotlin layout code or XML attributes.

## 4. Typography

Use Figtree, already shipped by `@astryxdesign/theme-neutral`. Do not add a font dependency. Do not copy Oura's proprietary fonts.

| Role | Astryx token | Size / weight / leading | Use |
|---|---|---|---|
| Display 1 | `--text-display-1-*` | 2.625rem / normal / 1.2381 | Rare hero numbers, not page titles |
| Heading 1 | `--text-heading-1-*` | 1.5rem / semibold / 1.3333 | Page title |
| Heading 2 | `--text-heading-2-*` | 1.25rem / semibold / 1.4 | Surface heading |
| Heading 3 | `--text-heading-3-*` | 1.0625rem / semibold / 1.4118 | Card/section heading |
| Body | `--text-body-*` | 0.875rem / normal / 1.4286 | Default copy |
| Label | `--text-label-*` | 0.875rem / medium / 1.4286 | Form labels |
| Supporting | `--text-supporting-*` | 0.75rem / normal / 1.6667 | Metadata, captions |
| Code | `--text-code-*` | 0.875rem / normal / 1.4286, monospace | Technical values |

Base size is 14px with a 1.2 scale on fine pointers. On coarse pointers below 1024px the installed theme adapts base to 16px with a 1.1736 scale. Use the tokens, not fixed pixel sizes, so that adaptation keeps working.

Android uses the same role names with Figtree resources where available; never introduce a second type scale.

## 5. Spacing, radius, elevation, motion

### Spacing

Use Astryx `--spacing-*` tokens:

- `1` = 4px, `2` = 8px, `3` = 12px, `4` = 16px, `5` = 20px, `6` = 24px, `8` = 32px, `12` = 48px.
- Page stacks use gap `4`; loading states and Not Found use gap `3`; fields and controls inside cards use gap `2`; tight label/value pairs use gap `1`.
- Never use a raw pixel spacing value when a token exists.

### Radius

- Inputs, buttons, chips: `--radius-element` (0.625rem).
- Cards, tables: `--radius-container` (0.75rem).
- Page-level containers: `--radius-page` (1.75rem).
- Pills and avatars: `--radius-full`.

### Elevation

- Cards are flat by default (`elevation='none'`).
- `--shadow-low` for popovers and Toasts; `--shadow-med` for the mobile nav sheet; `--shadow-high` only for genuinely modal layers.
- Borders carry structure; shadows carry layering.

### Motion

- `--duration-fast` 125ms for hover/focus; `--duration-medium` 300ms for layout transitions; `--duration-slow` 700ms only for skeleton shimmer.
- Use `--ease-standard` / `--ease-entrance` / `--ease-move` for entrances and `--ease-exit` for exits.
- Astryx emits `prefers-reduced-motion: reduce` handling. Do not loosen it.

## 6. Layout and responsive behaviour

Goal: the same professional layout from a 320px phone to an ultrawide desktop — fluid, centred, never stretched, never clipped, and never forcing page-level horizontal scroll.

### 6.1 Fluid foundation

- Use fluid widths: `width: 100%`, a `max-width` on the content column, and `min-width: 0` on every flex/grid child that contains text.
- Cap the dashboard content column at 1280px (`--breakpoint-xl`). On wider screens the extra space becomes symmetric side gutters; cards and text do not stretch.
- Use `clamp()` only when a size must interpolate, with token-derived bounds. Never set fixed viewport heights or fixed pixel widths on content containers.
- Wrap long values with `overflow-wrap: anywhere`. Product names, credentials and dates must wrap, never cut.
- Respect `env(safe-area-inset-*)` on notched devices. Use `100dvh` for viewport height, not `100vh`.
- Keep icon/image aspect ratios; no fixed-height container may crop its content.
- The layout must still work at 200% browser zoom.

### 6.2 Breakpoint treatment

Breakpoints come from the installed theme: `sm` 640, `md` 768, `lg` 1024, `xl` 1280, `2xl` 1536.

| Width | Treatment |
|---|---|
| < 400px compact phone | Single column, `MobileNav`, full-width cards, gutters at spacing `2`, stacked form controls |
| 400–639px phone | Single column, `MobileNav`, gutters at spacing `3`, inputs at 100% width |
| 640–767px large phone | Single column, cards centred with max width 560px |
| 768–1023px tablet | `AppShell` + `SideNav`, content column capped at 1280px, gutters at spacing `4` |
| 1024–1279px laptop | `SideNav`; side-by-side cards only when each keeps a 320px minimum |
| 1280–1536px desktop | Centred content column, max 1280px, symmetric gutters |
| > 1536px ultrawide | Same 1280px cap; never stretch cards or text to fill the screen |

Orientation does not change the rules: follow available width, not device name. At `md` and above the active nav item uses `aria-current="page"`.

### 6.3 Component behaviour at small sizes

- Navigation: `MobileNav` below `md`, `SideNav` at `md` and above. Both expose the same items and one-click Sign out. No item is hidden without a reachable path.
- Forms: one column below `sm`; label above its control; inputs 100% width. Side-by-side fields are allowed only when each can stay at least 240px wide.
- Tables: wrap `Table` in a scrollable container inside its `Card` so the page never scrolls horizontally. Keep the semantic label and make the scroll affordance visible.
- Toasts and Banners: anchor to the safe area; max width `min(440px, calc(100vw - spacing * 4))`; wrap text instead of truncating.
- Popovers and modal layers: max width `90vw`, max height `calc(100dvh - spacing * 8)`, with internal scrolling.
- Skeletons: match the real content's width and height so loading causes no layout shift.
- Worker Product tiles: one column below 600dp, two columns at 600dp and above, each capped at 480dp. Product names wrap; never truncate or stretch a tile.

### 6.4 Android

- Use window-size classes and resource qualifiers, not fixed dp widths.
- Portrait phones use one column; landscape phones, foldables and tablets use two columns only when each tile stays at least 240dp.
- Lists scroll vertically; there is no horizontal scroll on any surface.
- Respect system font scale: tiles grow with text instead of clipping it.

### 6.5 Acceptance criteria

For every viewport in the verification matrix:

- the page has no horizontal scroll;
- no text is clipped, no control is off-screen, and no elements overlap;
- every interactive target is at least 44px/44dp and has visible focus;
- the active nav state and a Back path are visible;
- forms are usable by touch and by keyboard;
- 200% zoom, dark mode and reduced motion all pass;
- skeletons match final content shape, so first load causes no layout shift.

### 6.6 Verification matrix

Check at 320×568, 360×640, 390×844, 430×932, 768×1024, 1024×768, 1280×800 and 1920×1080, plus landscape phone, 200% zoom, dark mode and reduced motion.

## 7. Components

Specs name the installed implementation to use. Adding a new UI dependency is not allowed for these components.

| Component | Rule |
|---|---|
| Button | Astryx `Button`. Primary uses `--color-accent`; destructive uses `--color-error`. Busy buttons stay focusable and expose `aria-busy`. |
| TextInput | Astryx `TextInput` inside a `<label>`. Set `isRequired`, correct `inputMode`, and `type=password` for credentials. |
| FieldStatus | Inline validation under the field. Message names the field and the problem. |
| Card | Astryx `Card`, flat, radius container, padding `3`. One idea per card. |
| Table | Astryx `Table` with an accessible label. `History` is newest first and append-only. On narrow screens its container scrolls internally so the page never scrolls horizontally. |
| Skeleton | Astryx `Skeleton`, page-shaped, first load only. Refetches keep stale content and show a busy note. |
| Banner | Astryx `Banner` with `role=alert` for page-load failure; include Retry when retry is possible. |
| Toast | Astryx `useToast`. Success confirms the named action; error carries the server's specific message and auto-hides after 7s. |
| EmptyState | Astryx `EmptyState` with a plain-language reason and one next action. |
| Breadcrumbs / SideNav / MobileNav | Astryx components; active item uses `aria-current`. |
| Not Found | Custom page: "Page not found", explanation that no data changed, and Back to Overview. |
| Worker Product tile | Android button with Product name + quantity + unit label only. Never Unit Price or money. Minimum 44dp height. |
| Worker status | Plain text status area for offline queue, Shift guard and action feedback. |

## 8. State model

Every view and mutation has explicit states. Do not leave a blank screen, a generic code, or a stuck spinner.

| State | Dashboard behaviour | Android behaviour |
|---|---|---|
| Idle | Ready input or loaded content | Ready tiles and status |
| First load | Page-shaped Astryx skeleton under one Suspense boundary | Blocking sign-in or product-list loading state |
| Refetch | Keep stale data; show a busy indicator | Show "Syncing…" without clearing queued entries |
| Success | Toast naming the action and object | Status text naming the action and object |
| Empty | EmptyState with reason and next action | Short status: nothing to show / queue empty |
| Error | Banner for page load, Toast for action, FieldStatus for validation; specific server message only | Status or dialog with the specific error, e.g. "Undo refused: …" or "Offline — entries stay queued locally" |

Rules carried from ADR 0008:

- Only navigation and form clearing are optimistic.
- Catalogue, stock and credential writes wait for server confirmation.
- No optimistic writes to money or stock.
- Busy buttons remain focusable.
- Unrecognised URL renders the custom Not Found page; unrecognised API path returns a real 404.

## 9. Consistency contract

### Dashboard — required

- Use Astryx components and token variables already installed in `dashboard/package.json`.
- Keep `dashboard/src/styles.css` limited to theme imports; new visual rules belong in `defineTheme` tokens, not ad-hoc CSS.
- No raw hex, `rgb()`, `hsl()` or hard-coded spacing in `dashboard/src`.
- Keep the token in `sessionStorage`; never `localStorage`.
- Preserve the full state table above on every new page or action.

### Android — required

- Use colour and type resources from section 3; no literal colours in Kotlin or XML.
- Show quantity and unit label only. Never Unit Price or money to a **Worker**.
- Keep one tap = one `SaleEntry`; store locally first, then sync.
- Keep Tunisia time and the two fixed **Shift** windows.
- Keep Undo limited to the **Worker**'s own last **SaleEntry** within 2 minutes while the **Shift** is open.

### Forbidden everywhere

- Generic error strings or raw status codes shown to users.
- Edit/delete affordances in **History**; **Undo** is the only correction path.
- Synonyms from `GLOSSARY.md` `_Avoid_` lists.
- New UI dependencies for components already provided by Astryx.
- Optimistic money or stock writes.

### Review checklist

1. Does every name match `GLOSSARY.md`?
2. Are colours, spacing, radius and motion from tokens?
3. Is there a visible active/nav state and a working Back path?
4. Are idle, first-load, refetch, success, empty and error all represented?
5. Does each error name the action, object and reason with no code or generic text?
6. Are touch targets at least 44px/44dp and focus visible?
7. Is reduced motion still respected?
8. On Android, is money/Unit Price absent and the Shift guard present?
9. Does the verification matrix in section 6.6 pass with no horizontal scroll, clipping or stretching?

## 10. Agent prompt guide

When implementing UI:

1. Read `GLOSSARY.md`, then this file, then the ADR for the surface you are changing.
2. Reuse the installed Astryx component named in section 7.
3. Apply tokens and responsive rules from sections 3–6; do not substitute personal preference.
4. Implement the full state row from section 8 before calling the work done.
5. Run the repo's existing checks after changes; do not invent new scripts.
6. If a design rule needs to change, update this file explicitly rather than diverging in code.

## 11. Known gaps

- The library templates are observational markdown analyses, not runnable design systems; they lack hover, loading/skeleton and error states. Section 8 fills those gaps from ADR 0008.
- Brand marks, logos and proprietary fonts from the inspiration source are intentionally excluded.
- Contrast of any future token change must be rechecked; this file states a target, not a substitute for verification.

## 12. References

- `GLOSSARY.md` — canonical vocabulary
- `V1_CONTEXT.md` — product rules
- `docs/adr/0007-owner-dashboard-pages-and-session.md`
- `docs/adr/0008-dashboard-loading-and-state-model.md`
- `dashboard/package.json` — Astryx 0.7.17, theme-neutral 0.7.17, React 19.3.1, react-router 8.5.3
- `C:\Users\asus\AppData\Local\hermes\design-md\awesome-design-md\design-md\oura\DESIGN.md` — visual seed (MIT, VoltAgent)
