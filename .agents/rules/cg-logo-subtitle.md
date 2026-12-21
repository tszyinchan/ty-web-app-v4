---
trigger: glob
description: CG Logo & Subtitle elements payload jsonb, cue live exception, typography/stroke/gradient rules, and desk UI.
globs: "**/src/app/core/domains/cg/cg-logo*, **/src/app/core/domains/cg/cg-subtitle*, **/src/app/core/domains/cg/cg-text-box.*, **/src/app/apps/jaxfr/features/cg/cg-text-style-editor.*"
---

# CG Logo & Subtitle Elements

Core CG rules: `.agents/rules/cg-core.md`. Shared Panel/Desk UI: `.agents/rules/cg-panel-ui.md`.

## Logo payload & layout
- `imageUrl` (http(s) or app path such as `/icons/3d/apps.png` — **never** a `data:image` base64 string), `fileName`.
- "Choose local image" uploads PNG/WebP to the public Storage bucket `cg-logo` (`CgService.uploadLogoImage`) and stores only the public URL. Additive SQL: `supabase/sql/cg-logo-storage.sql`.
- Logo `scale` is a CSS transform. Optional stored `width` still applies if present.

## Subtitle payload & layout
- Vertical placement uses the same 9-grid as other elements. The caption box is shrink-to-fit (`width: max-content`, `max-width: 100%` of Stage); `layout.width` is **not used** (old stored values are ignored, no Width control).
- Anchor + X / Y give the **Anchor point**; **Alignment** (`payload.style.textAlign`: `left` \| `center` \| `right`) says which part of the box sits on that point horizontally: left = box left edge at the point (extends right), center = box centered on it, right = box right edge at it (extends left). Center-column Anchors use the Stage midpoint as the point. The box is **never clamped** to the Stage (overflow is intended). Multi-line text uses the same direction as Alignment. Clicking an Anchor sets Alignment to that Anchor's side once (keeps the default on-screen); the operator may change it after. Alignment is placement, so changing it does not flip News / Show to Custom.
- Subtitle `scale` only multiplies type size (`1` = ffmpeg FontSize 16.1 / PlayRes 288, about 5.6% of frame height); Show preset Scale 1 is about 7.2%.
- Payload fields: `lines` (`string[]` — one cue per element; a cue may contain `\n`), `index` (`number` \| `null` = blank / off air), `cursor` (last clicked row; kept when Blank), `style.preset` (`news` \| `show` \| `custom`; default `news`), optional `style.fontFamily` (CSS stack), `transition.duration_ms` (cue crossfade; `0` = cut, default `400`).
- Optional paint on the same style object (`CgTextPaint`, written by `textPaintToCss`): `fontWeight` (`700` = bold; absent = News 400 / Show 500), `italic`, `underline`, `strike`, `gradientTo` + `gradientAngle` (`gradientTo` present = two-stop fill from `color`, angle `90` = left to right; absent = solid).
- The chosen font applies to the whole cue (Chinese, English, digits). Latin runs keep 0.4× 字距 unless the face is Latin (`isLatinFontStack`: Oswald, Bebas Neue, Inter, Segoe UI, Roboto, Impact, Arial). Underline and strikethrough paint only on the fill copy. This is **not** Package Appear.
- `normalizeSubtitlePayload` must not re-parse stored `lines` (that would split dual-line SRT cues and desync `index`).

## Subtitle cue (live exception)
Up / Down / click / Blank patch only `index` / `cursor` immediately (no Package Save): optimistic local state, small Realtime `{ kind: 'cue' }` on Package + Layer tokens, then coalesced `tyapp_cg_layer_set_cue` (latest wins; does not rewrite `lines`). Paste / Load .txt or .srt still patch the full `lines` array and publish a full overlay snapshot. Cue Fade / Cut patches `payload.transition.duration_ms` the same way. Unsaved News/Show must not leak to OBS. Overlay shows `lines[index]` and crossfades cues inside the caption (not Layer opacity). `index = null` is blank; `cursor` stays so Down continues and Up goes back. SRT import strips sequence numbers and timestamps; each cue is one queue line.

## Logo & Subtitle desk UI
- **Logo desk**: Anchor is 3×3 `app-cg-anchor-grid`. X / Y (px) / Scale inputs (no Unit / Width controls). X / Y labels say which edge they measure from (`From right`, `From top`); on a centered axis the input is a greyed `—` and the value is ignored (value kept in data). Desk **Outline** toggle (not saved, not OBS): thick yellow rim + red outer shadow.
- **Subtitle desk**: column A = monitor + Source + footer; column B = Cue (Up / Down / Blank / Fade-Cut, then ms) + filling queue; column C = Place (Anchor pill + **Align** left / center / right icon pill under it + X/Y/Scale (no Width); same ignored-axis `—` behaviour as Logo) then Style (no text-align control there). Empty Logo-only toolbar is hidden.
- Cue bar icons: `keyboard_arrow_up` / `keyboard_arrow_down` / `content_paste`; **Blank** and **Load .txt / .srt** stay words.

## Subtitle & shared text style rendering
- Caption box is shrink-to-fit (Align moves it relative to the Anchor point; may overflow the Stage) and only wraps at Stage width.
- News = white fill, regular weight, `ScaleY` 1.11, `Spacing` 1.68. Black outline is a **behind** `-webkit-text-stroke` copy (fill on top); never stroke and fill on the same span (OBS CEF has no `paint-order`; 8-way `text-shadow` is jagged on CJK). Show is larger, slightly gold, thicker behind-stroke.
- Font dropdown: **Web fonts (any computer)** vs **Installed on OBS PC**; Other… is a text field for a local family name (`customFontOpen`). CJK default: 華康中黑體 / JhengHei.
- Style row: Bold / Italic / Underline / Strikethrough (icons) and Solid / Gradient. Gradient adds End color + Angle (default 90°, left to right); Start is the existing Text Color. Decoration and gradient are fill-only so the stroke copy stays a single color and the line is not drawn twice. Gradient clip is the literal class `.sub-fill.is-gradient` (`-webkit-background-clip: text`); OBS CEF drops the keyword `text` when it is passed through a CSS variable and paints a solid bar. Absent paint fields keep the old look.
- Type size is Stage pixels (`--cg-uh` on the 1920×1080 canvas, see Stage canvas in `cg-core.md`), never `vh` / `cqh`; font-size stays on the inner text (`.ticker-text`, `.brk-text`), not the positioned box. `document.fonts.load` before cue swap (400ms cap).
