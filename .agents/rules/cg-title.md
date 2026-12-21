---
trigger: glob
description: CG Title element payload jsonb, templates, Live bar, broadcast/rev, and Title desk UI (cg-title-desk).
globs: "**/src/app/core/domains/cg/cg-title*, **/src/app/apps/jaxfr/features/cg/cg-title*"
---

# CG Title Element & Desk

Core CG rules: `.agents/rules/cg-core.md`. Shared Panel/Desk UI: `.agents/rules/cg-panel-ui.md`.

## Title payload jsonb
Nested under `payload.title` so it does not collide with the Breaking / Ticker `items` array:
- `title.items` (`{ id, variant, index, a, b, c, source }`)
- `title.onAir` (item ids on screen; same template may overlap)
- `title.live` (`{ a, b, source, on }` — Live bar text)
- `title.liveLayout` (Live bar's own background + slots; absent on an old row means copy that layer's current Story + locator once)
- `title.styles` (`a` / `b` / `c` shown as Primary / Secondary / Accent, each a `CgSubtitleStyle`)
- `title.variants` (one `background` + `slots` per template)

### Templates & legacy key mapping
- Templates:
  - `strap` (Index Secondary, Headline Primary)
  - `name-super` (Name Primary then Title Secondary)
  - `credit` (Role Secondary then Name Primary)
  - `name-source` (Name left, Title on the next line, Source at the right of Name)
  - `name-stack` (Name then Title, two lines)
  - `banner` (Headline Accent)
  - `locator` (Label Primary)
  - `story-locator` (Headline left, Subhead on the next line, Locator at the right of Headline)
- Read maps old keys: `headline` → `strap`, `name-tag` → `name-super`, `small-tag` → `credit`, `live` → `locator`, `special` → `banner`, `two-line` with source → `story-locator`, `two-line` without source → `name-stack`. The old `two-line` place is kept on `story-locator`.

### Slot layout & Live bar
- Each slot is `{ anchor, x, y, width, align }`. Anchor is that word's own 9-grid cell (`anchoredBoxCss`). X / Y / Width are design pixels on a 1920-wide stage (`1` = 1/1920 of Stage width, the same share as Logo px). On a centred axis that X or Y is ignored. Align is `left` | `center` | `right` inside the box.
- A stored slot without `anchor` is replaced by the template default (old percent boxes are not reused).
- Background keeps its own image, anchor, and position. Each word is its own box and does not push its neighbours. Text longer than its box squashes on X inside that box only (`titlePlace`); a short word sits on the align edge. Changing Primary / Secondary / Accent size does not resize the box.
- The Live bar has its own place (`title.liveLayout`, same boxes as Story + locator: Headline, Subhead, Locator). It is not a queue template and is not stored under `variants.live` (that legacy key is Locator). When `liveLayout` is absent, read copies the current Story + locator layout so an old layer stays put; after that the two copies are independent. Turning the Live bar on still takes queue `story-locator` items off; it does not touch `name-source`. Text paint stays Primary / Secondary.
- `payload.transition.duration_ms` fades a card on or off (`0` = cut). Layer `layout` is stored but not used for placement.

### Broadcast, RPC & Copy
- On/Off and Live Push broadcast `{ kind: 'title', layerId, onAir, live, seq }` then `tyapp_cg_layer_set_title_air` (jsonb_set `title.onAir` and `title.live` only).
- Content `rev` excludes `title.onAir` and `title.live.on`; Live text stays in `rev`.
- The safety-poll state includes `titles` so a lost On/Off is recovered like a lost cue.
- Queue text edits, Text style, or Item style still full-publish.
- Copy Layer clears `onAir` and `live.on`.

## Title desk UI (`cg-title-desk`)
Full-width, replaces the left-monitor / right-config split for Title only. Four big tabs **內容 / 文字樣式 / 項目樣式 / 設定** in VB.NET TabControl style (active tab white and joined to its panel, inactive grey and shorter; big 40px, small 30px; they wrap to two rows when narrow, never a dropdown). Each small-tab page is one panel, sections split by divider lines.
- **內容**: left = layer monitor (projected from `CgLayerEdit`, 16:9, 480px when narrow with a 收起 monitor button) + Live bar (On air switch, Headline / Subhead / Locator each shows the pushed on-air text beside the label, then Clear and Push; each input suggests that field's last 15 pushed lines for this layer from localStorage `cg-title-live-history:{public_token}`, and picking one only fills the box); right = Queue (drag, On/Off, `Template — text`, Edit, Delete, editing row highlighted + 正在編輯, Clear all) + eight template small tabs over one form (Push, or Update / Cancel).
- **文字樣式**: Primary / Secondary / Accent small tabs, mapping lines, other-slot summary, one shared `cg-text-style-editor` (`sizeUnit="px"`), read-only three-slot compare table.
- **項目樣式**: nine small tabs (Live last, independent copy of Story + locator, stated in the UI): Background, Background place (3×3 `app-cg-anchor-grid`, stored anchor values unchanged), per-word Text place (Anchor grid, From left / From bottom / Width in px, Align pill; heading names the text slot), Outline + Fade, read-only overview of all nine.
- **設定**: Layer name, Layer Look (this layer only, not Package Look), Copy to package, Copy layer OBS, Delete layer (confirm).
- Display is px: font `px = vh × 10.8`, Background place `px = % × 19.2` (X) / `% × 10.8` (Y); storage stays vh / % (`cg-title-units.util.ts`, written only when the operator edits). Title word slots were already stored as design px. Title word Align is a Left / Center / Right pill.
- Fade / Cut is the card transition, not Package Appear.
