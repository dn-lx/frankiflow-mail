# FrankiFlow Mail – Design

Source of truth for the look of FrankiFlow Mail v2. Values live in `src/styles/tokens.css`;
components use the CSS variables, never raw hex values. Calm, dense, readable: a team mailbox
for a cleaning company, not a marketing page. One accent (teal), neutral greys, no gradients,
no glass, no glow, no emoji as icons. The one exception is the opt-in Glass style (see below).

## Styles

Four looks, chosen in Settings > Appearance (the choice is stored per browser, like the language). **Taunus green is the default.** Each style has a small preview card in the picker.

| Style | Navigation on desktop | Font | Notes |
| --- | --- | --- | --- |
| Taunus green (`taunus`) | Dark 96px rail (compose, folders, More, Settings) | Alegreya Sans | Day groups and label chips in the list, centred reader, hills on the sign-in page |
| River mist (`mist`) | Static sidebar with folders and labels | Figtree | Light panels, river skyline on the sign-in page |
| Evening (`evening`) | Top tabs (first six folders + More) | Red Hat Text / Display | Always dark (the light/dark choice is disabled), warm compose button |
| Glass (`glass`) | Floating frosted rail (same items as Taunus) | Figtree | Opt-in. Bright colour mesh behind frosted panes, electric blue accent. Light, dark and system all apply |

- `<html data-style>` selects the palette: `src/styles/tokens.css` = Taunus, `src/styles/palettes.css` = Mist and Evening, `src/styles/glass.css` = Glass. Components only use CSS variables.
- Tablet and phone share a drawer and top bar across styles. Phones also have a bottom bar. On desktop, Taunus, Evening and Glass open the full sidebar as a drawer from "More".
- Fonts are self-hosted through `next/font/google` (downloaded at build time, served from our own origin, so the CSP stays `font-src 'self'`).
- Scenery on the sign-in page is static SVG in `public/scenes/`, set by `src/styles/style-scenery.css` via `data-part` hooks.
- `tests/ui-style.test.ts` checks text and border contrast of all four styles.

### Glass

- **The one exception to "no glass, no gradients".** Only Glass uses gradients (the mesh and the action buttons) and translucency. The other three styles keep the rules above.
- Structure: a mesh page; the rail, top bar, list and reader are frosted, floating cards with a lit 1px edge. Blur sits on a few large panes (rail, bars, list, reader, cards, drawer), never on a row. Rows are inset tiles with hover, selected and open states.
- Colours: `--color-*` are solid values (what text sits on). `--glass-mesh-*` and `--glass-pane*` are the mesh stops and translucent panes. The test composites every pane over every mesh stop and checks text on the result. The two dark blocks must stay identical.
- Preview: the picker card shows a mini mesh with two arcs and translucent tiles, in fixed colours.
- Fallbacks: without `backdrop-filter` support, under `prefers-reduced-transparency: reduce` or `prefers-contrast: more`, panes become opaque (`--glass-*-solid`) and blur is removed. Forced colours use system colours only, with no blur and no gradient buttons. Every screen stays readable without the mesh or blur.

## Colour

Light is the default. Dark applies with `data-theme="dark"`, or `data-theme="system"` plus OS
dark. Both dark blocks in `tokens.css` must stay identical (checked by `tests/app-logic.test.ts`);
Glass has the same rule for its two dark blocks in `glass.css` (checked by `tests/ui-style.test.ts`).
The token names in the table below are shared by all styles; Glass only changes their values.

| Role | Tokens | Use |
|---|---|---|
| Surfaces | `--color-bg`, `--color-surface`, `--color-surface-2`, `--color-surface-hover`, `--color-surface-selected` | page, cards/panes, toolbars and previews, hover, selected row |
| Text | `--color-text`, `--color-text-secondary`, `--color-text-muted`, `--color-text-inverse` | body, supporting, meta (≥ 4.5:1 on every surface) |
| Borders | `--color-border`, `--color-border-strong` | dividers; inputs and secondary buttons (≥ 3:1) |
| Accent | `--color-accent` (marks only), `--color-accent-solid` (primary buttons), `--color-accent-text` (links), `--color-accent-subtle` (selected, pressed) | teal #1F8A8A brand (Glass: electric blue #1A56F0) |
| Danger | `--color-danger`, `--color-danger-subtle`, `--color-on-danger` | destructive buttons, inline errors |
| Soft danger | `--color-danger-soft-bg/-hover/-text/-border` | destructive buttons that must not glare in dark themes (light = solid danger) |
| Status | `--color-warning(-subtle)`, `--color-success(-subtle)`, `--color-demo-bg/-text` | offline banner, saved states, DEMO badge |
| Paper | `--color-paper` | light page behind rendered mail HTML (#fff, #e8eaed in dark) |
| Focus | `--focus-ring`, `--focus-ring-color` | every `:focus-visible` |

Label colours are fixed swatches (teal, blue, green, amber, red, purple, grey) and are always
paired with the label name, never colour alone.

## Type

- Family: `--font-sans` (system UI stack); `--font-mono` for codes and credentials only. No web fonts.
- Scale: `--font-size-xs` 12, `-sm` 13, `-base` 15, `-md` 17, `-lg` 20, `-xl` 24 (px).
- Weights: 400 normal, 500 medium (buttons, labels), 600 bold (headings, unread rows).
- Line height: `--line-height` 1.55 (1.4 compact), `--line-height-tight` 1.3 for headings.
- One `h1` per page; headings in order. Sentence case. Ellipsis is "…" with no space before it.

## Spacing

4-px based scale: `--space-1` 4, `-2` 8, `-3` 12, `-4` 16, `-5` 20, `-6` 24, `-7` 32, `-8` 48.
Use `--gap`, `--pane-pad`, `--row-pad-*` and `--list-row-*` for layout that follows density.
Density `compact` (`data-density`) tightens rows, controls (32 / 28 px) and avatars (28 px).

## Radii and elevation

- `--radius-sm` 6 px: buttons, inputs, chips, small cards. `--radius` 10 px: cards, dialogs.
  `--radius-pill`: badges and counters.
- Shadows are subtle: `--shadow-sm` cards, `--shadow-md` menus and popovers, `--shadow-lg`
  dialogs and the composer.
- Layers: `--z-sticky` 10 < dropdown 100 < composer 200 < overlay 300 < dialog 400 < toast 500
  < banner 600 < tooltip 700.

## Motion

- `--duration-fast` 120 ms (hover, press), `--duration-base` 200 ms (enter/exit, panels),
  `--duration-slow` 320 ms (drawers, sheets); easing `--ease`.
- Animate `opacity` and `transform` only. Motion explains a change; it never delays input.
- `prefers-reduced-motion: reduce` sets all durations to 0 ms. Never hide content behind an animation.

## Breakpoints

The mail shell uses three layouts, set in `components/shell/hooks.ts` (`useLayout`, also `data-layout` on the shell):

| Width | Shell layout |
|---|---|
| < 700 px | phone: single pane, bottom bar, full-screen composer and sheets, 44-px targets |
| 700–1099 px | tablet: navigation is a drawer (menu button), list and reader split (list at most 50 %) |
| ≥ 1100 px | desktop: navigation per style (static sidebar in Mist, rail in Taunus and Glass, top tabs in Evening), list (`--list-width`) + reader, resizable splitter |

Components add finer breakpoints where they need them (for example 420, 599, 639 and 1023 px);
the composer sheet switches at 1023 px, matching `composer-provider.tsx`.

Check every screen at 375, 768 and 1440 px, and at 699/700 and 1099/1100 px around the shell
breakpoints: no horizontal scroll, no clipped text.
`pointer: coarse` raises every interactive target to at least 44 × 44 px.

## Icons

- Sizes: 14 (inline in chips and meta), 16 (small buttons, menus), 20 (toolbar and icon
  buttons), 24 (bottom bar, empty states, error cards). No other sizes.
- Line icons from `ui/icon.tsx`, 1.75 stroke, `currentColor`. Icon-only buttons always have an
  accessible name and a matching tooltip (`IconButton` `label`).

## Components

- **Button**: `primary` (one per view), `secondary`, `ghost`, `danger`. Labels are verbs
  ("Save signature"), no trailing punctuation. Loading shows a spinner and sets `aria-busy`.
- **IconButton**: ghost by default; `pressed` for toggles (accent-subtle background).
- **Forms**: every field has a visible, connected `<label>`; hints and errors via
  `aria-describedby`; errors in `--color-danger` with text, not colour only.
- **Dialog**: native modal, title + optional description, footer actions right-aligned,
  destructive action last and `danger`. Escape closes; focus returns to the trigger.
- **Menu**: keyboard navigable, danger items last.
- **Toast**: short past-tense confirmation ("Settings saved."); Undo where an action can be
  reversed. Errors use `describeError()`; raw codes are never shown.
- **Badge**: `neutral`, `accent`, `success`, `warning`; DEMO badge in demo mode everywhere.
- **Thread row**: states in this order, weakest to strongest: hover < open < checked < hover on
  open or checked < pressed. The open row has a tint and a left accent bar (only that row);
  checked rows share one tint. Unread: sender and subject bold; read: sender in body text,
  subject quieter, preview muted. Date right-aligned with fixed-width digits. Hover actions float
  over the end of the subject and preview lines, never over sender, count or date. Compact
  density uses a 28-px avatar; the selection checkbox replaces the avatar on hover, focus and
  while selecting.
- **Empty states**: icon (24), one-line title, one helpful sentence, optional single action.
- **Mail HTML**: only through DOMPurify and the sandboxed frame on `--color-paper`.

## Language and tone

English is the default UI language; German (informal "du") is optional. Every string goes
through `registerStrings` with both `en` and `de`. Buttons must fit in both languages: test
the longer German labels at 375 px.
