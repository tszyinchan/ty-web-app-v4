---
trigger: glob
description: CG Panel & shared Layer desk UI details (layout, Studio vs Direct, controls, mouse wheel, Material buttons, shared desk chrome).
globs: "**/src/app/apps/jaxfr/features/cg/cg-package-edit.*, **/src/app/apps/jaxfr/features/cg/cg-package-list.*, **/src/app/apps/jaxfr/features/cg/cg-layer-edit.*, **/src/app/apps/jaxfr/features/cg/cg-on-air-dialog.*, **/src/app/apps/jaxfr/features/cg/cg-anchor-grid.*, **/src/app/apps/jaxfr/features/cg/_cg-desk-ui.scss, **/src/app/apps/jaxfr/features/cg/_cg-pill.scss, **/src/app/core/domains/cg/cg-wheel.directive.ts"
---

# CG Panel / Desk UI

Vocabulary and ownership: see `.agents/rules/cg-core.md`. Element-specific desk details live in `cg-title.md`, `cg-news-ticker.md`, `cg-logo-subtitle.md`, and `cg-clock-weather-finance.md`.

**Panel layout (top to bottom, no left column):** (1) **Monitor bar** — one row, same in both modes: Back + `Package:` name + Studio/Direct + sync (`On air ×N`, fixed slot) | small Preview | **Take →** | small Program (no text labels, hover titles only). Direct keeps both monitors; Take is disabled once the package exists (Direct auto-saves; unsaved package shows **Create**). Package settings at the right, label above each control, in one row: Channel／Source, Appear (+ ms, room reserved), Look, monitor Alpha/Dim, Enlarge Program (`open_in_full`), **Copy OBS**, **Delete package** (`mat-flat-button.danger-btn`). Nothing in the bar changes position when mode / Fade-Cut switches. Below 1120px the settings hide behind a `tune` icon button (no label) and open as a floating glass card with no title (scrim click or Esc closes); monitors always stay. (2) **Layers strip**, always visible: one card per Layer. The 16:9 monitor is the same width as the bar monitors (`--cg-mon-w`, Package Look). The bar under it, left to right: `drag_indicator`, On/Off `.cg-switch`, name. Drag the handle to reorder (horizontal `cdkDropList`). No heading, no status dot, no `…`, and no catalog chips. A dotted card the same outer size (2px dotted `--app-button-border`) holds a layer-type dropdown, then a larger plus button in that color. 設定 is a desk tab only. Click the selected card again to close the desk. (3) **Layer panel** (router outlet). Package level owns only Copy OBS + Delete package; Layer level owns Copy to package + Copy layer OBS + Delete layer (設定 tab) — never two homes. Host is a size container; breakpoint 1120px (`@container`): below it the bar stacks and a 收起 monitor button appears (960 screen). The panel fills the viewport and does not scroll. The monitor bar and the Layers strip keep their own height (the strip scrolls sideways when the cards do not fit). The Layer panel takes whatever height is left; its tab body scrolls on both axes when the controls do not fit.

## Edit mode (per package, localStorage `cg-package-edit-mode:{id}`)
| Mode | Monitors | Package mix | Take |
|---|---|---|---|
| **Studio mode** ON (default) | Pending \| On air on Package column | Waits for **Take**: name, role, Appear, Package Look, Layer existence / On-Off / z-order | Required |
| **Studio mode** OFF (= Direct) | One On air monitor | Auto-saves (debounced ~450ms) + Realtime broadcast | Hidden once package exists (first **Create** still needed); turning Studio off while dirty promotes immediately |

Layer content is never gated by Package Take (see Ownership in `cg-core.md`). Hide-mid-edit workflow: Package Off → Take → edit Layer → On → Take. Skipping Take after Off can still hit OBS while visible — accepted risk.

## Layer desk has no Studio mode
Layer content (Logo and Subtitle) is always Live: edits write through to DB, then publish to OBS (debounced ~450ms). The desk does not show an on-air reminder row.

## On air / Pending
- Studio: two 16:9 Stages — **Pending left** (`CgMixPreview`, draft), **On air right** (`CgOutputFrame`: the real `/o/<package token>` page in a 1920×1080 iframe, scaled). New unsaved Package: On air empty.
- Direct: one On air Stage (`CgOutputFrame`, not the draft). The same iframe instance stays mounted when switching Studio / Direct (no reload).
- **Enlarge On air** (`open_in_full`, header after Copy OBS) opens `CgOnAirDialog` (MatDialog, no animation): same `CgOutputFrame` at up to 1600px wide, with its own Alpha / Dim (shares `packageBackdrop`) and Close. Disabled until the package exists.
- Layer tiles use `CgMixPreview` (`wide`, `forceVisible`, Package pending Look) — same component as the desk monitor.
- Live cue (Up / Down / Blank / Paste / Load) and Cue Fade / Cut always update On air immediately in both modes. One Alpha / Dim (Package settings, label Monitor) drives every Panel stage: bar monitors, layer tiles, the Layer desk, and Enlarge Program. No second Layers toggle. No Backdrop label.

## Controls & heights (Panel & Desk)
- `.cg-seg-btn`, `.cg-seg-toggle`, `.cg-pill`, `input`, `select`: uniform **28px** outer height, `box-sizing: border-box`.
- Inputs/selects: 1px border. `.cg-pill` is one recessed track (`--app-input-bg`, 1px `--app-button-border`, plus `--app-input-shadow`). Only the selected option is a button (`--app-button-primary-bg`); unselected options are text or icons with no fill, border, or shadow. Icon options sit in equal 24px cells so the glyphs share one center line. Multi-select text paint stays a merged button row.
- `.cg-seg-btn`: `height/min-height/max-height/line-height: 28px` (overrides Aero 32px).
- `.cg-monitor-toolbar` locked to 28px (`flex-shrink: 0; overflow: hidden`) so preview position is stable with or without Apply / Discard.

## Mouse wheel (every number input and dropdown)
Hover is enough (no focus needed); the field swallows the wheel. Directives `appCgWheel` (number `input`) and `appCgWheelSelect` (`select`) live in `core/domains/cg/cg-wheel.directive.ts`; they read the ngModel value and emit the next one (`appCgWheelChange`), the component writes the model the same way typing does. Up = increase; dropdown down = next option, stops at both ends. Alt = fine (step ÷10), Shift = coarse (×10; Windows moves the delta to `deltaX`). Off-grid values snap to the grid first (0.104 → 0.11). Clamped to `min` / `max`; an unchanged value emits nothing. Layer content is Live, so wheel edits go to OBS like typing (450ms debounce); no lock when on air.
- Steps: X / Y 0.1, Scale 0.05, ms 50 (fine 10, coarse 500; wheel floor `CG_WHEEL_MIN_FADE_MS` so it never turns into Cut), Size (% of Stage height) 0.1, 字距 0.01, 行距 0.05, Scale X / Y 0.05, Stroke 0.01, Shadow Angle 15 (fine 1, coarse 45, wraps 360 → 0), Shadow Distance / Radius 0.5, Gradient Angle 15 (same wrap as Shadow Angle). Breaking seconds 1 (fine 1, coarse 5, clamp 2–60), Breaking height 1 (fine 0.5, coarse 5). Ticker speed 0.5 (fine 0.1, coarse 5), gap 0.5 (fine 0.1, coarse 2), fade width 1. Ticker X / Y / Width / Height are stage pixels (step 1, fine 1, coarse 10; X −1920–1920, Y −1080–1080, width and height at least 8). Up hides Width. Title X / Y / Width 1 (design px on 1920; width clamp 8–1920; fine 0.1, coarse 10).
- Font wheel skips "Other…". Cue ms writes are debounced and coalesced in `CgService.patchLayerTransition` (draft updates at once).

## Always desktop (Panel only)
`/cg/new`, `/cg/edit/…` lock the phone viewport `width=1280`. The Panel itself has no `min-width`: it reflows on its own width with `@container` (≥1120px side by side; narrower stacks, big/small tabs wrap to two rows, monitors shrink, 收起 monitor buttons). **List** is responsive. Overlay `/o` and `/cg-live` stay `width=device-width`. Unlock when leaving Panel.

## Theme and buttons
- No fixed CG palette; follow the operator's Aero/Material + light/dark. Do not recreate `_cg-theme.scss`.
- Real Angular Material only, not hand-rolled `.cg-btn`:
  - Either-choice groups (Channel/Source, Fade/Cut, Color/B&W, Alpha/Dim, Live/Custom, Solid/Gradient, Cue Fade/Cut, Align, Anchor, Title tabs, Studio/Direct): `mat-button-toggle-group.cg-pill` (text groups also keep `cg-seg-toggle`). Anchor is the 3×3 `app-cg-anchor-grid` everywhere (stored values 1–9 unchanged); Layer / Title tabs use `.vb-tabs` instead of dropdowns.
  - One-shot actions (Delete / Copy OBS `content_copy` / Choose local image / catalog / cue / Copy): `mat-stroked-button.cg-seg-btn`.
  - Only **Create** / **Take** / Logo **Apply**: `mat-flat-button` primary.
  - Destructive: `mat-flat-button.danger-btn`.
  - **Studio / Direct** is a `.cg-pill` in the Package monitor toolbar only (labels Studio and Direct). Layer On/Off is `.cg-switch`.
  - Back is plain circular `<a class="cg-back">`. Package Copy OBS sits right after Package Alpha/Dim. The half-window settings button is the `tune` icon only.
- Sentence case labels; no uppercase transform.

## No global toolbar
`<app-toolbar>` hidden for Panel paths via `isCgPanelPath()`. **List** (`/cg`, `/cg/list`) uses the normal AppToolbar through `HeaderService` (title, back to Welcome, Refresh, New package). Panel keeps Back / Studio / Direct / Take inline.

## Shared Layer desk chrome
- Single preview for that one Layer. Alpha/Dim follows the Package control. Desk Look is **Layer Look only** (`layerLookOnly`); Package B&W does not grey the desk. Desk force-shows the layer even when Package Off (`forceVisible`). Desk does not bind Package Appear duration.
- Tiles: Stage thumb the same width as the bar monitors, then a bottom bar: `drag_indicator`, On/Off, **name** (custom `name`, or Element type if blank).
- **Every Layer desk (shared chrome in `_cg-desk-ui.scss`, mixin `desk-ui`)**: big VB.NET-style tabs **內容 | 樣式 | 設定** (Title: 內容 | 文字樣式 | 項目樣式 | 設定), one white panel, sections split by divider lines (no per-section boxes). Small tabs (Queue template, Title text slot, Item style template) are the same style one size smaller (30px). Long lists (Timezone, Clock Format Pattern) stay dropdowns; Fade／Cut, Align, B／I／U／S, Live／Custom stay pills.
  - **內容** order: layer monitor (16:9, own content + own Look, ignores Package; 448px wide / 480px narrow with 收起 monitor) → 直播控制 → Queue／Cue list → 新增內容 last. No on-air reminder bar.
  - **樣式** order: ① Place (Anchor 3×3 `app-cg-anchor-grid` + X / Y / Width / Height, all px) → ② Style (shared `cg-text-style-editor`, font px) → ③ Layer 進出 (Fade／Cut + ms; Subtitle and Breaking only, labelled as the layer's own, not Package Appear; other layers show a note).
  - **設定**: Layer name, Layer Look, Copy to package (current package first, `Name (this package)` adds a draft copy), Layer OBS, Danger zone Delete layer (confirm).
  - Display only is px: font `px = vh × 10.8`; position / size `px = % × 19.2` (X, Width) / `% × 10.8` (Y, Height), px layouts ×1 (`cg-title-units.util.ts`); storage is unchanged and written only when the operator edits. Ticker speed / gap / fade width keep their own units. No Inherit / Follow package option.
- Greyscale is a per-layer host `filter` and always cuts. Package Appear only drives host opacity. Must not change z-order.
