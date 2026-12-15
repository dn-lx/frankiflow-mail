# FrankiFlow Mail – Design

Source of truth for the look of FrankiFlow Mail v2. Values live in `src/styles/tokens.css`;
components use the CSS variables, never raw hex values. Calm, dense, readable: a team mailbox
for a cleaning company, not a marketing page. One accent (teal), neutral greys, no gradients,
no glass, no glow, no emoji as icons.

## Styles

Three looks, chosen in Settings > Appearance (the choice is stored per browser, like the language). **Taunus green is the default.**

| Style | Navigation on desktop | Font | Notes |
| --- | --- | --- | --- |
| Taunus green (`taunus`) | Dark 96px rail (compose, folders, More, Settings) | Alegreya Sans | Day groups and label chips in the list, centred reader, hills on the sign-in page |
| River mist (`mist`) | Static sidebar with folders and labels | Figtree | Light panels, river skyline on the sign-in page |
| Evening (`evening`) | Top tabs (first six folders + More) | Red Hat Text / Display | Always dark (the light/dark choice is disabled), warm compose button |

- `<html data-style>` selects the palette (`src/styles/tokens.css` = Taunus, `src/styles/palettes.css` = the other two); components only use CSS variables.
- Tablet and phone use the same drawer, top bar and bottom bar in every style. On desktop, Taunus and Evening open the full sidebar as a drawer from "More".
- Fonts are self-hosted through `next/font/google` (downloaded at build time, served from our own origin, so the CSP stays `font-src 'self'`).
- Scenery on the sign-in page is static SVG in `public/scenes/`, set by `src/styles/style-scenery.css` via `data-part` hooks.
- `tests/ui-style.test.ts` checks text and border contrast of all five palettes.

## Colour

Light is the default. Dark applies with `data-theme="dark"`, or `data-theme="system"` plus OS
dark. Both dark blocks in `tokens.css` must stay identical (checked by `tests/app-logic.test.ts`).

| Role | Tokens | Use |
|---|---|---|
| Surfaces | `--color-bg`, `--color-surface`, `--color-surface-2`, `--color-surface-hover`, `--color-surface-selected` | page, cards/panes, toolbars and previews, hover, selected row |
| Text | `--color-text`, `--color-text-secondary`, `--color-text-muted`, `--color-text-inverse` | body, supporting, meta (≥ 4.5:1 on every surface) |
| Borders | `--color-border`, `--color-border-strong` | dividers; inputs and secondary buttons (≥ 3:1) |
| Accent | `--color-accent` (marks only), `--color-accent-solid` (primary buttons), `--color-accent-text` (links), `--color-accent-subtle` (selected, pressed) | teal #1F8A8A brand |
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

| Width | Layout |
|---|---|
| < 480 px | phone: single pane, bottom bar, full-screen composer and sheets, 44-px targets |
| 480–639 px | large phone: same structure, roomier padding |
| 640–1023 px | tablet: sidebar becomes a drawer (menu button), list + reader stacked or split |
| ≥ 1024 px | desktop: sidebar + list (`--list-width`) + reader, resizable splitter |

Check every screen at 375, 768 and 1440 px: no horizontal scroll, no clipped text.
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
- **Empty states**: icon (24), one-line title, one helpful sentence, optional single action.
- **Mail HTML**: only through DOMPurify and the sandboxed frame on `--color-paper`.

## Language and tone

English is the default UI language; German (informal "du") is optional. Every string goes
through `registerStrings` with both `en` and `de`. Buttons must fit in both languages: test
the longer German labels at 375 px.
