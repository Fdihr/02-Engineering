---
name: CTI Workbench
description: Vestas "weather window" editorial intelligence desk and operational workbench for evidence-grounded threat memos.
colors:
  blue-sky: "#005aff"
  blue-sky-mid: "#4ba6f7"
  blue-sky-soft: "#96c8f0"
  blue-sky-band: "#cbe3f8"
  blue-sky-tint: "#e5f1fb"
  night-sky: "#1f3144"
  night-sky-75: "#576573"
  night-sky-50: "#8f98a1"
  night-sky-25: "#c7ccd0"
  slate-ink-secondary: "#606d7b"
  slate-control: "#88929c"
  rule-grey: "#e3e5e8"
  hover-grey: "#f1f2f3"
  sunken-paper: "#f8f9f9"
  canvas-white: "#ffffff"
  dark-shell: "#172534"
  dark-sunken: "#1a2a3b"
  dark-hover: "#26394d"
  dark-tint: "#263f5c"
  dark-band: "#2f4d6b"
  signal-green: "#1e7b34"
  signal-green-tint: "#e7f2ea"
  signal-green-dark: "#7ed6a0"
  signal-green-tint-dark: "#24423a"
  caution-amber: "#f2b600"
  caution-ink: "#7a5a00"
  caution-tint: "#fdf4d6"
  caution-ink-dark: "#f2c94c"
  caution-tint-dark: "#4a4227"
  alert-red: "#c8102e"
  alert-red-tint: "#fbe8eb"
  alert-red-dark: "#ff8a80"
  alert-red-tint-dark: "#4a2a33"
typography:
  desk-title:
    fontFamily: "\"Vestas Sans\", Arial, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 400
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  title:
    fontFamily: "\"Vestas Sans\", Arial, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 300
    lineHeight: 1.286
    letterSpacing: "0em"
  headline:
    fontFamily: "\"Vestas Sans\", Arial, sans-serif"
    fontSize: "1.4375rem"
    fontWeight: 500
    lineHeight: 1.25
    letterSpacing: "-0.018em"
  stat-figure:
    fontFamily: "\"Vestas Sans\", Arial, sans-serif"
    fontSize: "1.3125rem"
    fontWeight: 500
    lineHeight: 1.15
    letterSpacing: "0em"
    fontFeature: "\"tnum\""
  heading:
    fontFamily: "\"Vestas Sans\", Arial, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 500
    lineHeight: 1.444
    letterSpacing: "0em"
  card-title:
    fontFamily: "\"Vestas Sans\", Arial, sans-serif"
    fontSize: "1.03125rem"
    fontWeight: 500
    lineHeight: 1.32
    letterSpacing: "-0.01em"
  label:
    fontFamily: "\"Vestas Sans\", Arial, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 500
    lineHeight: 1.333
    letterSpacing: "0em"
  body:
    fontFamily: "\"Vestas Sans\", Arial, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.6
    letterSpacing: "0em"
  ui:
    fontFamily: "\"Vestas Sans\", Arial, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "0em"
  meta:
    fontFamily: "\"Vestas Sans\", Arial, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.35
    letterSpacing: "0em"
    fontFeature: "\"tnum\""
  mono:
    fontFamily: "ui-monospace, \"Cascadia Mono\", Consolas, monospace"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0em"
rounded:
  micro: "3px"
  control: "4px"
  surface: "8px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  2xl: "32px"
components:
  topbar:
    backgroundColor: "{colors.night-sky}"
    textColor: "{colors.canvas-white}"
    height: "56px"
    padding: "0 24px"
  role-switch-active:
    backgroundColor: "{colors.night-sky-75}"
    textColor: "{colors.canvas-white}"
    typography: "{typography.meta}"
    rounded: "{rounded.micro}"
    padding: "3px 9px"
  button-primary:
    backgroundColor: "{colors.blue-sky}"
    textColor: "{colors.canvas-white}"
    typography: "{typography.ui}"
    rounded: "{rounded.control}"
    height: "36px"
    padding: "0 16px"
  button-primary-hover:
    backgroundColor: "{colors.night-sky}"
    textColor: "{colors.canvas-white}"
  button-secondary:
    backgroundColor: "{colors.canvas-white}"
    textColor: "{colors.night-sky}"
    typography: "{typography.meta}"
    rounded: "{rounded.control}"
    height: "32px"
    padding: "0 12px"
  button-secondary-hover:
    backgroundColor: "{colors.hover-grey}"
  input-search:
    backgroundColor: "{colors.canvas-white}"
    textColor: "{colors.night-sky}"
    typography: "{typography.ui}"
    rounded: "{rounded.control}"
    height: "36px"
    width: "276px"
    padding: "0 12px 0 34px"
  segmented-group:
    backgroundColor: "{colors.sunken-paper}"
    rounded: "{rounded.control}"
    padding: "2px"
  segmented-active:
    backgroundColor: "{colors.canvas-white}"
    textColor: "{colors.night-sky}"
    typography: "{typography.meta}"
    rounded: "{rounded.control}"
    height: "30px"
    padding: "0 12px"
  chip-active:
    backgroundColor: "{colors.blue-sky-tint}"
    textColor: "{colors.night-sky}"
    typography: "{typography.meta}"
    rounded: "{rounded.control}"
    height: "34px"
    padding: "0 10px"
  relevance-direct:
    backgroundColor: "{colors.alert-red-tint}"
    textColor: "{colors.alert-red}"
    typography: "{typography.meta}"
    rounded: "{rounded.control}"
    height: "22px"
    padding: "0 8px"
  relevance-indirect:
    backgroundColor: "{colors.caution-tint}"
    textColor: "{colors.caution-ink}"
    typography: "{typography.meta}"
    rounded: "{rounded.control}"
    height: "22px"
    padding: "0 8px"
  relevance-watch:
    backgroundColor: "{colors.blue-sky-tint}"
    textColor: "{colors.blue-sky}"
    typography: "{typography.meta}"
    rounded: "{rounded.control}"
    height: "22px"
    padding: "0 8px"
  relevance-none:
    backgroundColor: "{colors.sunken-paper}"
    textColor: "{colors.slate-ink-secondary}"
    typography: "{typography.meta}"
    rounded: "{rounded.control}"
    height: "22px"
    padding: "0 8px"
  desk-lead-sheet:
    backgroundColor: "{colors.canvas-white}"
    textColor: "{colors.night-sky}"
    rounded: "{rounded.surface}"
    padding: "26px 28px 20px"
  desk-rail:
    backgroundColor: "{colors.sunken-paper}"
    textColor: "{colors.night-sky}"
    rounded: "{rounded.surface}"
    padding: "20px 22px"
  folio-card:
    backgroundColor: "{colors.canvas-white}"
    textColor: "{colors.night-sky}"
    rounded: "{rounded.surface}"
    padding: "20px 22px 16px"
---

# Design System: CTI Workbench

## Overview

**Creative North Star: "The Weather Window"**

CTI Workbench pairs an analytical intelligence desk with a disciplined operational workbench built on the established Vestas "weather window" visual system (`app/dashboard/design_system.css` and `app/dashboard/run_view.css`). A dark Night Sky top navigation bar anchors the viewport above a crisp, high-legibility paper canvas where hairline rules, quiet sunken panels, and disciplined Vestas Sans typography carry structure without boxed dashboard clutter.

Every surface is designed for Operate-mode desktop browsers under tight analytical deadlines. On **The Desk & Archive** (`#/home`), the latest briefing sits open for immediate reading beside a role-adaptive sunken rail, above a searchable three-column archive of memo folios. One explicit capability model governs both `Analyst` and `Stakeholder` experiences on the same calm visual hierarchy—hiding unpublished drafts, pipeline runs, and authoring controls from stakeholders while preserving direct one-click entry into evidence-backed briefings.

Full light (`:root`) and dark (`.dark`) theme parity is built into the token layer, shifting from bright paper and cool mist-grey surfaces to deep Night Sky slate without altering hierarchy, contrast, or semantic status cues.

**Key Characteristics:**
- Night Sky top navigation bar paired with a bright white light canvas and deep Night Sky dark canvas, separated by crisp hairline rules rather than heavy card chrome.
- Single primary interactive accent in Blue Sky, balanced by three restrained functional status hues for publication, caution, and failure or direct organizational risk.
- Locally hosted Vestas Sans across three optical weights (Light, Standard, Medium) with synthetic bold disabled and tabular numerals across all counts, dates, and tables.
- Role-aware shell and Desk layout (`Analyst` vs `Stakeholder`) driven by a single capability contract ready for Entra ID / SSO role claims.
- Desktop-first Operate-mode geometry (`1564px` max container width) with full light/dark parity, `prefers-reduced-motion` safeguards, and zero decorative kickers or accent strips.

## Colors

The palette pairs cool marine-slate neutrals and pure paper clarity with a single high-chroma Blue Sky interactive voice and restrained functional signal hues. All canonical hex values are defined in the frontmatter and exposed as `:root` and `.dark` CSS custom properties in `app/dashboard/design_system.css`.

### Primary
- **Blue Sky** (`--vs-blue-sky-01` / light `--action`, `--ring`): Primary action buttons, text links, focus outlines, active tab underlines, `Ready for review` and `Running pipeline` status marks, and `Watch` relevance pills.
- **Blue Sky Mid** (`--vs-blue-sky-02` / dark `--action`, `--observed`): Interactive primary accent in dark mode so controls maintain legible contrast on Night Sky surfaces, and observed-evidence indicators.
- **Blue Sky Soft** (`--vs-blue-sky-03` / `--shell-ring`, dark `--action-strong`, dark `--ring`): Active top-bar navigation underline, shell focus rings, dark-mode focus outlines, and dark-mode `Watch` relevance text.
- **Blue Sky Tint & Band** (`--tint` light / dark, `--band` light / dark): Quiet selection fills for active filter chips, selected context rows, current table rows, text selection (`::selection`), and active process-node halos.

### Secondary
- **Night Sky** (`--vs-night-sky` / light `--shell`, `--ink`, `--action-strong`, `--covered`; dark `--canvas`, `--on-action`): Primary body ink and sticky top-bar fill in light mode, primary action hover fill in light mode, and the main page canvas in dark mode.
- **Dark Shell** (dark `--shell`): Slightly deeper marine slate for the sticky top bar in dark mode so navigation separates cleanly from the Night Sky canvas.
- **Signal Green & Tint** (`--fn-green` and `--fn-green-tint`, light and dark pairs): `Published` memo status marks, completed step states, and positive completion cautions.
- **Caution Amber, Ink & Tint** (`--fn-yellow`, `--caution-ink`, `--fn-yellow-tint`, light and dark pairs): `Interrupted`, `In progress`, `Plan approved`, and `Gap` status marks; `Indirect relevance` pills; caveat text highlights and warning banners.
- **Alert Red & Tint** (`--fn-red`, `--fn-red-tint`, `--shell-red`, light and dark pairs): `Failed` pipeline status marks, validation errors, destructive remove links, and `Direct Vestas relevance` pills.

### Neutral
- **Canvas White** (`--canvas` light, `--on-action` light, `--shell-ink`; dark `--ink`, `--covered`): Primary reading surface, lead briefing paper sheet, archive folio cards, and top-bar text.
- **Sunken Paper** (`--sunken` light and dark): Recessed structural panels including the right-hand Desk rail (`Workbench queue` / `Coverage snapshot`), the full-bleed Key Judgement band, the Implications for Vestas panel, the `#process-bar` strip, segmented control tracks, and `<pre>` code viewers.
- **Hover Surface** (`--hover` light and dark): Subtle row and secondary button hover fill across queue items, coverage filter rows, audit timeline rows, and clickable memo claims.
- **Hairline Rule** (`--rule` light and dark, `--shell-rule`): Universal `1px` dividers separating sections, metadata rows, table rows, card perimeters, and top-bar controls.
- **Control Stroke** (`--control` light and dark): Input borders, select borders, secondary button strokes, hovered lead-sheet borders, and scrollbar thumbs.
- **Secondary Ink** (`--ink-2` light and dark, `--shell-ink-2`): Timestamps, scope descriptors, subtitles, form labels, secondary counts, and `General sector` relevance pills.
- **Scrim & Translucent Overlays**: Modal backdrop scrim (`rgb(31 49 68 / 0.45)` light, `rgb(0 0 0 / 0.55)` dark), translucent shell band (`rgb(150 200 240 / 0.35)`), role-switch track (`rgb(255 255 255 / 0.04)`), and tinted semantic borders on relevance pills (`0.22–0.35` alpha matching each pill's foreground hue).

### Named Rules
**The One Action Accent Rule.** Blue Sky is reserved strictly for interactive controls, active navigation/selection states, live review/running status marks, and `Watch` relevance—never decorative fills or competing brand accents.

**The Paired-Theme Parity Rule.** Every color role resolves through `:root` and `.dark` CSS custom properties so switching themes preserves hierarchy, semantic recognition, and contrast across both paper-white and Night Sky canvases.

## Typography

**Display / UI / Body Font:** Vestas Sans (with Arial, sans-serif fallback; locally hosted `.otf` files at weights `300`, `400`, and `500`)
**Mono Font:** System monospace stack (`ui-monospace, "Cascadia Mono", Consolas, monospace`)

**Character:** Clean, Scandinavian editorial clarity built for dense analytical reading and rapid scanning. Font synthesis is explicitly disabled (`font-synthesis: none`) with normal kerning, antialiased rendering, and `tabular-nums` (`.figures`) applied across every count, date, stat, and numeric table column.

### Hierarchy
- **Desk Title** (`400`, `1.875rem` / `30px`, line-height `2.25rem`, letter-spacing `-0.02em`): Top-level page heading on `#/home` (`Intelligence briefings`).
- **View Title** (`300`, `1.75rem` / `28px`, line-height `2.125rem–2.25rem`): Interior route titles (`.page-head h2`, `#/new` H1, memo document title `.doc-title`, login H2, `.run-question`).
- **Headline** (`500`, `1.4375rem` / `23px`, line-height `1.25`, letter-spacing `-0.018em`, `text-wrap: balance`): Open Lead Briefing sheet headline on the Desk spread.
- **Stat Figure** (`500`, `1.3125rem` / `21px`, line-height `1.15`, `tabular-nums`): Three-column summary counters inside the right-hand Desk rail (`Published`, `In review`, `Incomplete` or `Briefings`, `Direct risk`, `Regions`).
- **Section Heading** (`500`, `1.125rem` / `18px`, line-height `1.5rem–1.625rem`): Top-bar app title (`CTI workbench`), `Briefing library` heading, memo section `h4` headings, pipeline headings, and modal sheet headers.
- **Card Title** (`500`, `1.03125rem` / `16.5px`, line-height `1.32`, letter-spacing `-0.01em`, 2-line clamp): Archive folio card headlines with a `2.64em` minimum height so rows align evenly across the 3-column shelf.
- **Label** (`500`, `0.9375rem` / `15px`, line-height `1.33`): Right-rail headings (`Workbench queue`, `Coverage snapshot`), drawer summaries, inspector headings, and context group titles.
- **Body** (`400`, `0.9375rem` / `15px`, line-height `1.5rem` base / `1.7` on memo paper, max measure `68ch–75ch`): Editorial memo prose and analysis descriptions. The Desk lead BLUF steps slightly to `0.96875rem` (`15.5px`, line-height `1.58`, max measure `72ch`) for effortless opening-paragraph scanability.
- **UI** (`400` / `500`, `0.875rem` / `14px`, line-height `1.35–1.52`): Top-bar links, primary buttons, form inputs, segmented labels, tables, queue titles, and folio BLUF excerpts (3-line clamp).
- **Meta** (`400` / `500`, `0.8125rem` / `13px`, line-height `1.25–1.45`, `tabular-nums`): Status marks, relevance pills, timestamps, secondary buttons, subtitle summaries, form labels, and footer facts. Process-bar step numbers and actor captions step down to `0.75rem` (`12px`).
- **Mono** (`400`, `0.8125rem` / `13px`, line-height `1.5`): Raw JSON/artefact inspection sheets and structured code fields.

### Named Rules
**The Three-Weight Restraint Rule.** Vestas Sans ships only `300`, `400`, and `500` with `font-synthesis: none`; establish hierarchy through scale, color contrast, and spacing—never `600`–`800` weights or synthetic bold/italic.

**The Tabular Evidence Rule.** All counters, dates, keyboard caps, process step numbers, and numeric columns carry `font-variant-numeric: tabular-nums` so operational metrics align without horizontal jitter.

**The No-Eyebrow Hierarchy Rule.** Page headers and briefing sheets lead directly with the title or headline—never uppercase kickers above headings; status, deliverable format, audience, and Vestas relevance sit immediately below the headline in one calm metadata row.

## Layout

CTI Workbench is an **Operate-mode desktop-only** web application anchored to a centered `1564px` max-width container with `24px` horizontal gutters and generous vertical rhythm (`28px` top main padding, `120px` bottom breathing room).

- **Persistent Shell:** A sticky `56px` Night Sky top bar spans full width with a `1px` bottom divider. On active run routes (`#/new`, `#/intent`, `#/review`, `#/audit`), a full-width sunken `#process-bar` sits directly beneath it (`14px 24px` inner padding, `11px` when slim); on `#/home` and `#/settings`, `#process-bar` remains `hidden`.
- **The Desk & Archive (`#/home`) Two-Tier Grid:**
  - *Page Header:* Single flex row (`padding-bottom: 16px`, `margin-bottom: 22px`, `1px` bottom rule) aligning `Intelligence briefings` and its tabular subtitle on the left with the single analyst-only `New analysis` CTA on the right.
  - *Upper Desk Spread:* Asymmetric two-column CSS grid (`minmax(0, 1.92fr) minmax(20rem, 1fr)`, `24px` gap, `align-items: stretch`) pairing the wide open Latest Briefing paper sheet on the left with the sunken role-adaptive right rail (`Workbench queue` for analysts, `Coverage snapshot` for stakeholders).
  - *Lower Briefing Library:* Separated by a full-width `1px` hairline rule (`margin-top: 30px`, `padding-top: 22px`). A single flex toolbar (`margin-bottom: 18px`) holds search, audience select, role-scoped segmented control, and any active region chip above a 3-column shelf of equal-rhythm memo folio cards (`repeat(3, minmax(0, 1fr))`, `18px` gap).
- **Interior Desktop Workspaces:**
  - *Memo Publication Review (`#/review`):* Two-column grid (`minmax(0, 1fr) clamp(20rem, 28vw, 26rem)`, `32px 48px` gap) pairing a `720px` centered paper sheet (`48px 60px` padding inside a `32px` sunken doc canvas) with a sticky evidence/quote inspector (`top: 72px`).
  - *Research Planning (`#/new`):* Focused `68rem` column with a 3-column scope drawer grid and paired `3fr : 2fr` question-to-search rows.
  - *Audit (`#/audit`) & Context Settings (`#/settings`):* Primary working column beside a fixed-width inspector rail (`26rem` on Audit, `27rem` sticky detail pane on Context Pack).
- **Spacing Rhythm:** Base steps at `4px` (tight metadata/field gaps), `8px` (control/chip gaps), `12px` (list rows and stat strips), `16px` (block margins and cell gutters), `24px` (grid/shell gutters and major padding), and `32px` (section separation).
- **Viewport Fallbacks:** Primary design target is desktop (`>= 1280px`). Below `1100px`, the Desk spread collapses to 1 column and the folio shelf drops to 2 columns; below `1023px`, interior two-column workspaces stack; below `700px`, the folio shelf drops to 1 column and search expands to full width. Mobile touch layouts are out of scope.

## Elevation & Depth

CTI Workbench is **flat and rule-driven by default**, relying on `1px` hairline dividers and tonal layering (`canvas` vs `sunken`) rather than heavy drop shadows. Subtle shadows are reserved for exactly three roles: distinguishing the open lead briefing sheet on the Desk, giving tactile feedback on hovered archive folios, and lifting true floating overlays above scrolling content.

### Shadow Vocabulary
- **Lead Sheet Rest** (`box-shadow: 0 8px 22px -14px rgb(31 49 68 / 0.16), 0 1px 2px rgb(31 49 68 / 0.05)`; dark: `0 10px 28px -16px rgb(0 0 0 / 0.5)`): Soft editorial lift on the primary open briefing sheet on `#/home`.
- **Lead Sheet Hover** (`box-shadow: 0 10px 26px -14px rgb(31 49 68 / 0.22), 0 1px 3px rgb(31 49 68 / 0.07)`; dark: `0 12px 30px -14px rgb(0 0 0 / 0.62)`): Deepened shadow paired with border emphasis when hovering the open briefing sheet.
- **Folio Card Hover** (`box-shadow: 0 8px 20px -14px rgb(31 49 68 / 0.22), 0 1px 3px rgb(31 49 68 / 0.06)`; dark: `0 10px 24px -14px rgb(0 0 0 / 0.55)`): Flat at rest; appears only on hover alongside a Blue Sky border and `1px` upward translation (`prefers-reduced-motion: no-preference`).
- **Floating Overlay** (`--shadow-float`: `0 12px 32px -12px rgb(31 49 68 / 0.28), 0 2px 6px rgb(31 49 68 / 0.08)`; dark: `0 16px 40px -12px rgb(0 0 0 / 0.55), 0 2px 6px rgb(0 0 0 / 0.3)`): Slide-over artefact drawer sheet, fixed bottom-right activity panel, and inline claim hover popovers.
- **Segmented Active Thumb** (`box-shadow: 0 1px 2px rgb(31 49 68 / 0.08)`): Minimal inset-track lift on the selected button inside a `.segmented` control.
- **Focus & Live Halos** (`outline: 2px solid var(--ring); outline-offset: 2px`; active process step `box-shadow: 0 0 0 3px var(--tint)`): Crisp keyboard focus rings and pulsing active pipeline halos (`2px` to `6px` band pulse when motion is enabled).

### Named Rules
**The Rules-Before-Shadows Rule.** Separate sections, lists, and secondary rails with `1px` hairline borders and `canvas`/`sunken` tonal contrast; apply shadows only to the lead briefing sheet, hovered folio cards, and floating overlay layers.

## Shapes

The form language is architectural, crisp, and restrained—never pill-heavy or playfully rounded.

- **Tight Corner Hierarchy:** Interactive controls, inputs, selects, filter chips, segmented tracks, and relevance pills use crisp slightly softened corners (`4px`, `--radius-control`). Primary cards, paper sheets, rails, and overlay panels use gently curved corners (`8px`, `--radius-surface`). Micro chrome (`<kbd>` caps and role-switcher inner tabs) tighten to `3px`. Only circular `12px` status dots, `22px` process nodes (`50%`), and the `40×24px` pill toggle switch (`999px`) are fully round.
- **Full Perimeter Borders:** Every bordered surface uses a uniform `1px solid` border around all four sides. Single-sided colored accent stripes are prohibited on rounded containers.
- **Full-Bleed Internal Bands:** Inside the rounded Lead Briefing sheet, the sunken Key Judgement band stretches edge-to-edge using negative horizontal margins (`0 -28px`) with `1px` top and bottom rules and `0` border-radius, preserving editorial sheet geometry instead of nesting a rounded box inside a rounded box.
- **Stroke SVG Iconography:** Desk UI icons (`search`, `plus`, `arrow`, `close`) render as inline `16×16` (`15px` displayed; `13px` inside dismiss chips) stroke SVGs (`stroke-width: 1.5`, `stroke-linecap: round`, `stroke-linejoin: round`) inheriting `currentColor`.

## Components

Every component is crisp, restrained, and state-responsive with `120ms` (`--t-fast`) micro-transitions on `cubic-bezier(0.2, 0, 0, 1)` (`--ease`), `200ms` (`--t-panel`) panel transitions, and global `prefers-reduced-motion: reduce` collapse to `1ms`.

### Buttons
Tactile, unambiguous hierarchy with one high-contrast Blue Sky primary action per view.
- **Shape:** Tight `4px` radius (`--radius-control`).
- **Primary:** Blue Sky fill (`--action`) with white text (`--on-action`), Medium (`500`) UI text (`0.875rem`), `34px` minimum height (`36px` with `0 16px` padding and `7px` icon gap on the Desk `New analysis` CTA). Hover shifts cleanly to Night Sky (`--action-strong`, dark Blue Sky Soft).
- **Secondary:** Transparent fill over canvas with `1px solid` control border (`--control`), `32px` minimum height, `0 12px` padding, meta-size ink text; hover fills with `--hover`.
- **Link & Inline Open Action:** Borderless Blue Sky text buttons with `3px` underline offset (`.btn-link`), or the Desk lead-sheet footer action (`Open memo` / `Read briefing`) pairing Medium Blue Sky text with a right arrow SVG that nudges `translateX(2px)` on card or button hover (when motion is allowed).
- **Top-Bar / Inverse:** `32px` height, `0 10px` padding, transparent fill with `1px solid` shell rule (`--shell-rule`), white shell text, hovering to `--shell-rule` fill (theme toggle, sign-out). Disabled buttons dim to `0.55` opacity with `not-allowed` cursor.

### Status Marks & Relevance Pills
Compact, color-and-shape-encoded semantic badges that read accurately at `13px` (`--text-meta`) in both light and dark themes.
- **Circular Status Marks (`.mark` / `.ai-mark`):** Inline `12px` circular glyph paired with `6px` gap and single-line status copy:
  - *Published (`.mark.done`):* Solid Signal Green dot and text (`--fn-green`).
  - *Ready for review (`.mark.ready`):* Solid Blue Sky dot and text (`--action`).
  - *Running pipeline (`.ai-mark` / `.mark.running`):* Blue Sky ring with centered `4px` dot; `.ai-mark` pulses opacity (`1.6s` loop when motion is enabled).
  - *Interrupted / Attention / Plan approved (`.mark.attention`):* Caution Ink text and ring with centered `6px` Caution Amber dot (`--caution-ink` / `--fn-yellow`).
  - *Failed (`.mark.failed`):* Alert Red text and ring containing a CSS linear-gradient `×` mark (`--fn-red`).
  - *Draft / Default (`.mark`):* Unfilled `1px` secondary-ink ring with primary ink text.
  - *Evidence & Coverage Marks:* Solid `--covered` dot (Covered), half-filled circle (Partial), Caution Amber center dot (Gap), dashed ring (Unclear), and `10px` horizontal dash (Closed).
- **Vestas Relevance Pills (`.desk-rel`):** `22px` height, `0 8px` padding, `4px` radius, `1px` translucent hue-matched border, Medium `13px` text:
  - *Direct Vestas relevance (`.is-direct`):* Alert Red ink on red tint (`rgb(200 16 46 / 0.24)` light border, `rgb(255 138 128 / 0.32)` dark).
  - *Indirect relevance (`.is-indirect`):* Caution Ink on amber tint (`rgb(122 90 0 / 0.22)` light border, `rgb(242 182 0 / 0.3)` dark).
  - *Watch item (`.is-watch`):* Blue Sky ink on Blue Sky tint (`rgb(0 90 255 / 0.24)` light; dark uses Blue Sky Soft text and `rgb(150 200 240 / 0.35)` border).
  - *General sector (`.is-none`):* Secondary ink on sunken paper with standard hairline rule border.

### Cards / Containers
Paper-like editorial containers balanced against quiet sunken operational rails.
- **Lead Briefing Paper Sheet (`.desk-lead`):** `8px` radius, white/Night Sky canvas, `1px solid` hairline border, `26px 28px 20px` padding, Lead Sheet resting shadow. Presents headline first (`1.4375rem`), single metadata bar (status mark, deliverable · audience, relevance pill), BLUF summary prose, optional full-bleed sunken Key Judgement band (`12px 28px` padding), optional `Implications for Vestas` block, and hairline-separated footer pairing tabular facts with the `Open memo` / `Read briefing` button. Hover deepens shadow and strengthens border (`--control` light, `--action` dark).
- **Role-Adaptive Sunken Right Rail (`.desk-rail`):** `8px` radius, sunken background (`--sunken`), `1px solid` hairline border, `20px 22px` padding, zero shadow. Opens with a hairline-underlined header and a 3-column tabular `.desk-summary-strip` (`14px 0` padding), followed by either interactive queue rows (`Workbench queue`, showing 3 items by default with `Show all N items` expansion) or interactive region/audience filter rows (`Coverage snapshot`, highlighting active filters with `--tint` fill and Blue Sky border) and a bottom editorial note.
- **Archive Folio Cards (`.folio-card`):** `8px` radius, `224px` min-height, `20px 22px 16px` padding, canvas background, `1px solid` hairline border, flat at rest. Structured in four fixed bands: 2-line clamped headline (`min-height: 2.64em`), hairline-underlined meta row (deliverable · audience + role-appropriate status mark or relevance pill), 3-line clamped BLUF excerpt, and hairline-topped footer (scope · sources + tabular date). Hover shifts border to Blue Sky, applies soft hover shadow, and lifts `1px`.
- **Memo Editorial Page & Implications Panel (`.page`, `.vestas-implications`):** `720px` max-width paper sheet (`48px 60px` padding, `8px` radius, `1px` border) set inside a `32px` sunken canvas, with inline interactive `.claim` buttons (hover underline, caveat amber tint, pinned Blue Sky tint) and an inset `20px 24px` sunken `Implications for Vestas` band linking external citation chips and internal context-card chips.
- **Floating Artefact Sheet & Activity Panel:** `8px` radius (left border on full-height `42rem` right slide-over drawer), `--shadow-float`, `z-index: 40–45`, paired with `--scrim` backdrop.

### Inputs / Fields
Clean `36px` operational controls with crisp `1px` control strokes and unmistakable Blue Sky focus rings.
- **Search Input (`.desk-search-input`):** `276px` desktop width, `36px` height, `4px` radius, `1px solid` control border, `0 12px 0 34px` padding housing a `15px` inline search SVG at `left: 11px`. Updates archive results in place without dropping focus.
- **Selects & Text Fields:** `36px` height (`40px` inside the `#/new` scope drawer), `4px` radius, canvas fill, `1px solid` control border, Blue Sky caret (`caret-color: var(--action)`), `2px` `--ring` focus-visible outline (`offset: 2px`), and Alert Red border on invalid state.
- **Segmented Control (`.segmented`):** `2px` padded sunken track with `1px` hairline border and `4px` radius; individual `.seg-btn` items are `30px` tall (`0 12px` padding), with `aria-pressed="true"` lifting onto `--canvas` with Medium weight and a subtle `1px` shadow.
- **Filter Chips & Toggle Switch:** `.chip-btn` (`28–34px` height, `4px` radius, sunken fill transitioning to `--tint` + Blue Sky border when pressed; active region chip includes a `13px` close SVG) and `.ecs-switch` (`40×24px` pill track with `16px` sliding thumb translating `3px` → `19px`).

### Navigation
- **Sticky Night Sky Top Bar (`.topbar`):** `56px` height, sticky `top: 0`, `z-index: 20`. Left cluster pairs the `16px`-tall white Vestas SVG wordmark and `CTI workbench` title with full-height `.topnav` links (`0 10px` padding, `--shell-ink-2` resting, white on hover/current, `2px` Blue Sky Soft bottom bar on `aria-current="page"`). Right cluster houses context-scoped run selector (`hidden` on `#/home` and for stakeholders), analyst ID input (`hidden` for stakeholders), the header `Analyst / Stakeholder` `.role-switch` toggle (`3px 4px` padded bordered pill group, `hidden` when SSO provides an authoritative server role), signed-in account label / sign-out button, and the `Dark theme` / `Light theme` toggle.
- **View Tabs (`.view-tabs`):** `40px`-tall horizontal tab buttons above a `1px` hairline rule with a `2px` Blue Sky bottom bar on `aria-selected="true"`.
- **7-Step Horizontal Process Bar (`.process-bar`):** Sunken full-width strip rendered on run routes (explicitly `hidden` on `#/home` and `#/settings`) with `22px` circular numbered nodes connected by `2px` track lines and an optional live status row (`aria-live="polite"`) below a hairline divider.

### Role-Adaptive Capabilities
A single explicit capability profile (`ACCESS_PROFILES` in `app/dashboard/run_view.js`) shapes the shell and Desk without splitting the design language:
- **Analyst:** Sees `Analyses`, `Memo`, `Audit`, and `Settings` in top nav; analyst ID field and `Test` fixture toggle; `New analysis` header CTA; both `Published` and `Ready for review` memos; the `Workbench queue` right rail (published / in-review / incomplete counts + prioritized incomplete/review items); and `All / Published / In review` library filter.
- **Stakeholder:** Top nav simplifies to `Briefings` and `Memo`; authoring, audit, settings, run switcher, analyst ID, `Test` fixture toggle, and `New analysis` CTA are hidden; only `Published` memos appear; right rail becomes `Coverage snapshot` (briefings / direct risk / regions counts + interactive region and audience filter rows); library filter switches to Vestas relevance (`All / Direct / Indirect / Watch`).
- **Keyboard Operability:** Global `Esc` closes overlay sheets; `J` / `K` step through interactive briefings and queue items on `#/home` and through claims on `#/review`.

## Do's and Don'ts

### Do:
- **Do** lead every page and briefing card directly with its title or headline, placing status marks, deliverable/audience context, and relevance pills on the metadata row immediately below it.
- **Do** use CSS custom properties from `app/dashboard/design_system.css` so every new surface inherits full `:root` light and `.dark` theme parity automatically.
- **Do** separate panels, metadata bars, and archive rows with `1px` hairline rules (`--rule`) and `canvas`/`sunken` tonal contrast before considering elevation.
- **Do** apply `.figures` (`font-variant-numeric: tabular-nums`) to every counter, date, shortcut cap, and numeric column.
- **Do** render UI icons as inline `16×16` stroke SVGs (`stroke-width: 1.5`, `currentColor`) matching the Desk icon helper rather than text symbols.
- **Do** gate every analyst-only navigation item, header CTA, queue rail, and filter through the shared capability contract (`getAccess()`) so `Stakeholder` view never leaks draft or pipeline controls.
- **Do** wrap non-essential animations and hover translations inside `@media (prefers-reduced-motion: no-preference)`.

### Don't:
- **Don't** place uppercase eyebrow kickers above page headings, lead briefing titles, or card headings.
- **Don't** attach single-sided colored accent bars (such as `border-left: 3px solid ...`) to rounded cards or containers.
- **Don't** specify bold weights (`600`–`800`) or rely on synthetic italics—Vestas Sans ships strictly at `300`, `400`, and `500` with `font-synthesis: none`.
- **Don't** show `#process-bar` or the top-bar analysis run selector on `#/home`.
- **Don't** introduce secondary brand accents or unstyled hardcoded hex colors that break Night Sky dark-mode contrast.
- **Don't** use raw Unicode glyphs (`+`, `−`, `×`, `✓`, `↓`) as UI icons on new or revised surfaces.
- **Don't** add mobile-first hamburger drawers or responsive dashboard chrome that compromises desktop scannability—CTI Workbench is an Operate-mode desktop workspace.
