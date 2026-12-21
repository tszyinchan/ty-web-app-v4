---
trigger: glob
description: CG core naming, DB schema, 9-grid layout, RPCs, publishing/traffic, Stage canvas, ownership, and Copy Layer — locked.
globs: "**/src/app/core/domains/cg/cg.service.ts, **/src/app/core/domains/cg/cg.model.ts, **/src/app/core/domains/cg/cg.util.ts, **/src/app/core/domains/cg/cg.constants.ts, **/src/app/core/domains/cg/cg-layer-view.ts, **/src/app/core/domains/cg/cg-stage.*, **/src/app/core/domains/cg/cg-program.*, **/src/app/core/domains/cg/cg-mix-preview.*, **/src/app/core/domains/cg/cg-output-frame.*, **/src/app/apps/cg/**, **/supabase/sql/*cg*.sql"
---

# CG Core

Display name is **CG** (broadcast Character Generator). Keep it. Do **not** rename to Overlay, Graphics, GFX, Live, Board, or Item.

This is the locked vocabulary for code, UI copy, DB, routes, and the subdomain. If a new Element needs a payload key, add it under `payload` jsonb — do not invent a parallel table or a second token scheme.
- Panel / Desk UI details: `.agents/rules/cg-panel-ui.md`
- Element payload & desk specifics: `cg-title.md`, `cg-news-ticker.md`, `cg-logo-subtitle.md`, `cg-clock-weather-finance.md`

| Surface | Locked name |
|---|---|
| Launcher / `tyapp_app_feature.name` | `CG` |
| Route | `/cg` (`/cg/list`, `/cg/new`, `/cg/edit/:id`, `/cg/edit/:id/layer/:layerId`) |
| Overlay path | `/o/:token` on the CG host; fallback `/cg-live/:token` on Jaxfr |
| Subdomain | `cg` → `https://cg.tszyin.com` / `http://cg.localhost:4200` |
| Code | `features/cg/`, `apps/cg/` (overlay), `core/domains/cg/` |
| Panel files | `cg-package-edit.*` (skeleton is `*-edit`; the page is still Panel) |
| Layer desk | `cg-layer-edit.*` nested on the Panel at `/cg/edit/:id/layer/:layerId` (not a second page) |

## UI words

| Word | Means | Example |
|---|---|---|
| **Package** | One look to use together | CH36, News SNG |
| **Element** | Kind in the catalog (code registry `CG_ELEMENT_CATALOG`) | Logo, Clock, Ticker |
| **Layer** | One instance inside a Package | CH36's Logo |
| **Panel** | This Package's operator page | Monitor bar + Layers strip + Layer panel |
| **Output** | OBS URL (full-frame transparent Stage) | Package Output (default), Layer Output |
| **Stage** | 16:9 canvas | Tile thumbs, On air / Pending, overlay |
| **On air** | What OBS has (last Save, or live in Direct) | Program monitor |
| **Pending** | Unsaved draft mix (**Studio mode** only) | Save promotes it to On air |
| **Direct** | OBS-style: edit Program live | Auto-save to air |
| **Studio mode** | OBS Studio Mode: Preview then Program | Pending \| On air; Save to air |

**Channel / Source** stay on the Package as `role`. Clock is not Timer. Overlay is the public page implementation, not a product noun. Jaxfr has no page transitions or UI entrance animations (removed on purpose); only the Welcome group open/close, loading spinners and CG playback fades (Appear, cue) animate. UI copy is **sentence case** (no `text-transform: uppercase`). **Studio mode** is not the **Alpha / Dim** stage backdrop.

## Tables and columns (final)

`tyapp_cg_package` PK `tb_tyapp_cgpk_id` (seq `tb_tyapp_cgpk_seq_no`):
`name`, `role` (`channel` \| `source`), `public_token`, `duration_ms` (`0` = cut, default `400` = fade), `look` (`color` \| `mono`), `user_id` → `tyapp_user.user_id`, `status`, `created_at`, `updated_at`, `deleted_at`

`tyapp_cg_layer` PK `tb_tyapp_cgly_id` (seq `tb_tyapp_cgly_seq_no`):
`package_id` → package PK, `element_type`, `public_token`, `layout` jsonb, `payload` jsonb, `visible` (On/Off), `look` (`inherit` \| `color` \| `mono`; default `inherit` = Package Look), `sort_order`, `status`, `created_at`, `updated_at`, `deleted_at`

Package `user_id` is the signed-in owner (`auth.uid()`). A user lists, opens, inserts, and updates only their own packages. Layers have no owner column; RLS and the write RPCs follow the parent package. Those write RPCs are `tyapp_cg_package_soft_delete_single_record`, `tyapp_cg_layer_soft_delete_single_record`, `tyapp_cg_layer_set_cue`, and `tyapp_cg_layer_set_title_air`. Overlay reads stay anonymous and do not check `user_id`: `tyapp_cg_get_output_by_token`, `tyapp_cg_get_output_state_by_token`, `tyapp_cg_get_output_version_by_token`. Additive SQL: `supabase/sql/cg-package-owner.sql`.

Tokens share one `/o/:token` space (unique across both tables in practice). Do not add a token table.

## Layout jsonb (9-grid placement)
Fields: `x`, `y`, `unit` (`percent` \| `px`), `anchor`, `scale`, `width`, `height`.
- **9-grid placement (every Element, now and future)** is inset-from-anchor, one shared function `anchoredBoxCss` in `cg.util.ts`: Anchor picks a cell of the Stage; X/Y are offsets from that cell's edges (Top right + 5,5 = 5 from right and top). On a centre axis the item is centered and that axis' X/Y is **ignored** (`anchorIgnoresAxis`): Top/Bottom center ignore X, Center left/right ignore Y, Center ignores both. Stored X/Y are kept so switching Anchor back restores them. Do not add a second positioning model for a new Element.
- **Ticker text window is the exception:** X / Y / Width / Height are stage pixels from the top left (`tickerLayoutPixels`). Anchor is stored `top-left` and not shown. An old percent layout is converted at read time so a full-width bottom crawl stays full-width at the bottom. The ticker background still uses the 9-grid.

## Realtime & safety poll
Overlay subscribes to Realtime broadcast `cg-output:{token}` (full snapshot on Save / lines change; live cue is `{ kind: 'cue', layerId, index, cursor, seq }`; live title is `{ kind: 'title', layerId, onAir, live, seq }`). Full fetch is `tyapp_cg_get_output_by_token` on connect, plus a 30s safety poll that first calls `tyapp_cg_get_output_state_by_token` (content `rev` + stored cues + titles, a few hundred bytes) and only downloads the full output when `rev` changed. `rev` is computed in the DB from what the overlay renders **excluding the live cue** (`payload.index` / `payload.cursor`) and Title `onAir` / `live.on`, so firing cues or title on/off never triggers a download; full outputs and Panel snapshots carry `rev`, and the overlay adopts it. Channel re-subscribe (after a drop) forces one full fetch. A cue whose broadcast was lost is recovered only when the DB cue disagrees with the screen on two polls in a row with no newer broadcast cue between them (the Panel broadcasts first, then writes the DB). A failed request never blanks the overlay. Do not go back to fast polling, and do not drop `tyapp_cg_*` tables.

## RPCs
`tyapp_cg_package_soft_delete_single_record`, `tyapp_cg_layer_soft_delete_single_record`, `tyapp_cg_get_output_by_token` (slim Layer rows — no `name` / timestamps — plus `rev`), `tyapp_cg_get_output_state_by_token` (`{ rev, cues, titles }`), `tyapp_cg_layer_set_cue` (jsonb_set `index`/`cursor` only), `tyapp_cg_layer_set_title_air` (jsonb_set `title.onAir` / `title.live` only), `tyapp_cg_get_output_version_by_token` (legacy; only for overlays not yet refreshed in OBS). Internal, not callable from the API: `tyapp_cg_build_output`, `tyapp_cg_layer_output_json`, `tyapp_cg_payload_without_air`. Additive SQL: `supabase/sql/cg-layer-cue.sql`, `supabase/sql/cg-traffic-v1.sql`, `supabase/sql/cg-title.sql` (run in the SQL editor before the frontend that calls them). `rev` excludes the subtitle cue and Title `onAir` / `live.on`.

## Publishing and traffic (locked)
Panel publishes by reading the DB output once and broadcasting it (the DB stays the single source of truth; never build an output snapshot in the browser). Publish only what OBS can see change:
- Layer content: `persistLayerContent` skips the publish when `layerContentSignature` (layout, look, payload without cue / `fileName`; not `name`) equals the last published one. `patchLayerPayload` / `patchLayerTransition` always publish and forget the signature. Unknown baseline = publish.
- Package save (Take / Direct): writes `update` only for Layers whose `visible` / `sort_order` changed (no `.select()`), inserts new rows selecting only ids, and returns the saved rows — no second full fetch. Package token publishes only when mix, `duration_ms`, `look` or `status` changed (Name / Role are not rendered); Layer tokens only for Layers whose `visible` changed or that were added / removed, or all of them when Package `duration_ms` / `look` / `status` changed.
- **Package token always publishes.** Layer tokens publish only when an overlay announced Realtime Presence (`role: 'overlay'`) on that channel; if Presence is not ready within `CG_PRESENCE_SYNC_WAIT_MS` the Panel assumes someone is listening. A failed RPC read is never broadcast as "nothing on air".
- List (`fetchAllPackages`) loads Layer summary columns only (never `payload`); `fetchPackageById` loads full rows. Panel closing leaves its send channels (`releaseOverlaySendChannels`); they re-join lazily.

## On air source (locked)
Panel **On air** is the real public overlay: `CgOutputFrame` loads `/o/<package token>` (`buildCgOverlayUrl`) in an iframe at OBS size 1920×1080 and scales it down (`ResizeObserver` → `transform: scale`). Same page and viewport as the OBS Browser Source, so layout matches what airs; it receives Realtime like OBS does. Do not go back to rendering On air from Panel state, and do not rebuild an On air mirror from the draft. The overlay root and the iframe are both `color-scheme: light` (a mismatch paints an opaque canvas). `CgService.onAirOutput` stays (set after a Realtime `send` succeeds, from `tyapp_cg_get_output_by_token`); it drives the Layer desk "on air" warning, not the monitor. Pending (Studio) stays `CgMixPreview` on the draft. Layer Output (`/o/<layer token>`) ignores Package On/Off by design.

## Stage canvas (locked)
Every `CgStage` (OBS overlay, Panel Pending, tiles, desk) lays out on a fixed **1920×1080** box in OBS pixels (`CG_STAGE_REFERENCE_WIDTH_PX` / `CG_STAGE_REFERENCE_HEIGHT_PX`) and scales it as a whole to fit its host (`ResizeObserver` → `translate + scale`, contain, centred; letterboxed on a non-16:9 overlay window, scale 1 on a 1920×1080 OBS source). Layout, wrapping, Title squash, stroke and shadow therefore only differ by the final scale. Rules:
- Elements never use `vh` / `vw` / `cqh` / `cqw`. Type size is `calc(<size> * var(--cg-uh))` (`--cg-uh` = 10.8px = 1% of Stage height); the stored Size numbers keep meaning "% of Stage height".
- **Logo `px`** (position, width, natural image size) is used as plain `px` on the canvas. Percent layouts are percent of the canvas.
- Desk-only guides (Logo / Title Outline) divide by `--cg-stage-scale` so they stay ~3 screen px on a small monitor; anything OBS sees must not use it.
- No `will-change` on the canvas (it would rasterise at 1920 and blur monitors). No per-overlay font overrides in `cg-overlay.scss`.

## Host vs inner
Package / Panel owns mix — which Layers exist, On/Off, z-order, OBS URL, **Appear** (Fade / Cut + `duration_ms` for the whole Layer going on or off), and **Package Look** as master bus. Package B&W greys **every** Layer (Layer Color cannot punch out). Package Color lets a Layer set Color / B&W. Layer desk has no Appear. Cue crossfade, News / Show, layout live on the Layer (`payload.transition.duration_ms` for cue). Package Cut must not force cue to cut. Each Layer fades in/out on its own using Package `duration_ms`; unchanged Layers stay put. Tile order is Stage **z-order** (first behind, last in front).

## Ownership (locked)
Package Studio gates **mix only** (membership, On/Off, z-order, Package Look, Appear). **Layer content** never waits for Package Take and never marks Package Unsaved. All Layer content (Logo and Subtitle: Name / Look / Source / Place / cue / Style) is always Live; there is no Layer Studio mode. The Layer desk warns when the layer is really on air. Take/Create flushes pending Layer Live writes, then updates mix columns only on existing layer rows (new rows still full-insert on first Create).

## Save scope
| Mode | Behavior |
|---|---|
| Studio | **Take** applies name, role, Appear, Package Look, and every Layer's existence / On-Off / z-order — not Layer content. Logo Live + subtitle cue write through; Logo Draft waits for Apply |
| Direct | Package mix auto-saves (~450ms, quiet toast). Layer content uses its own Live / Draft path |

## Copy Layer
Shared content clone (`copiedLayerPayload`): new `public_token` (never share the OBS URL), subtitle `index = null`. Title copy clears `title.onAir` and `title.live.on`.
- **Another package:** INSERT now, same name, same On/Off, sort at the front, publish that package. Stay on the source desk.
- **This package** (dropdown first, `Name (this package)`): same as adding an Element (`duplicateLayerDraft` into the draft, just after the source), but the row is a copy. Name is the tile name plus ` copy`. Starts On. Desk opens on the copy. Studio waits for Take; Direct autosaves. No second insert path.
Additive SQL: `supabase/sql/cg-layer-look.sql`. Layer name SQL: `supabase/sql/cg-layer-name.sql`.

## Do not revive
`tyapp_cg_slot`, `component_type`, `_cg-theme.scss` (and its mixins).
