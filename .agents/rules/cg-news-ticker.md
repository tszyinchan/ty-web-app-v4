---
trigger: glob
description: CG Breaking & Ticker elements payload jsonb, shared wall-clock sync, vertical glyphs, and cg-news-queue desk UI.
globs: "**/src/app/core/domains/cg/cg-breaking*, **/src/app/core/domains/cg/cg-ticker*, **/src/app/core/domains/cg/cg-news-*, **/src/app/apps/jaxfr/features/cg/cg-news-queue.*"
---

# CG Breaking & Ticker Elements

Core CG rules: `.agents/rules/cg-core.md`. Shared Panel/Desk UI: `.agents/rules/cg-panel-ui.md`.

## Breaking payload jsonb
- Fields: `items` (`{ id, text, enabled }[]` — stable ids), `breaking.secondsPerItem` (default 8, clamp 2–60), `style` (`CgTextPaint`, preset `custom`), optional `background`, `transition.duration_ms` (crossfade between lines; `0` = cut). Layer `layout.height` is the fixed text-box height.
- Each stored character counts toward the 24 limit (`CG_BREAKING_MAX_CHARS`). On screen, `cgNewsVerticalGlyphs` lays one cell per mark.
- Enabled lines loop forever; one line stays up. Playback runs on the **shared wall clock**, never per-viewer history: slot `floor(now / seconds)` shows playable line `slot mod count` (`breakingSlot` / `breakingItemAt`), and every viewer swaps just after the same boundary (`msToNextBreakingSlot`), so OBS, a browser tab and the Panel show the same line. No epoch is stored.
- Edits keep the local feel: a deleted id, or an id retired by "Next pass", keeps its on-screen text until the slot ends; "Apply now" keeps the id so the on-screen copy changes in place; a viewer that just loaded shows the current slot at once. Layer Off then On joins the current slot (it does **not** restart at the first line).
- The text window is a grid: both crossfade stacks share `grid-area: 1 / 1` and stay in flow. Type size stays at Style Size × layout Scale (column width is `1em`); only the vertical axis shrinks (`breakingFitScale` → `--cg-brk-fit` on each stack, times Scale Y). A short line keeps its own squash, so the crossfade does not zoom.
- **Vertical cells (`cg-news-glyphs`)**: halfwidth punctuation next to a CJK ideograph becomes fullwidth, then brackets, quotes, dashes and ellipses map to Unicode vertical forms (`︵﹁︱⋮` and the rest of that set). `，` `。` `、` keep `vert` so the mark sits in the top-right of the cell. A Latin word of two or more letters, and halfwidth quotes or brackets that stayed halfwidth, rotate 90° clockwise; digits, `.`, `%`, a single Latin letter, `／` and circled numbers stay upright in the cell. ASCII spaces are dropped. `--` becomes `——` and `...` becomes `……` before that map. Style 行距 is the gap under each cell. Font size is on `.brk-text` in Stage pixels (`--cg-uh`, see Stage canvas in `cg-core.md`).

## Ticker payload jsonb
- Same `items`, `style`, and optional `background`.
- `ticker.direction` (`horizontal` default, or `vertical`), `ticker.speed` (percent per second of Stage width when horizontal, Stage height when vertical), `ticker.gap` (em, along the scroll), `ticker.fadeLeft` / `ticker.fadeRight` (exit / entry edge: left-right, or top-bottom when vertical), `ticker.fadeWidth` (percent of the text window).
- Layer `layout` for the text window is stage pixels from the top left (`tickerLayoutPixels`). X and Y may be negative, down to one stage off that edge. Vertical ignores stored width: the column is one cell wide and X is its left edge; Height is how much of the column is visible. Horizontal Width is the bar. Ticker background still uses the 9-grid.
- Endless belt on the **shared wall clock**: belt travel is `now × speed` in Stage px (`tickerBeltPosition`; the span is 1920 or 1080), and the virtual belt is the playable lines in queue order at their measured lengths (hidden `.ticker-measure` copies; gap included).
  - Horizontal measures width and moves right to left. `--` is shown as `——` and `...` as `……`; other characters stay as typed.
  - Vertical measures height, draws each line with the same cells as Breaking (`cgNewsVerticalGlyphs`), and moves up.
- When the entry edge frees up, the next line is the virtual-belt slot at or after the tail (`tickerBeltSlot`), so every viewer with the same queue shows the same frame; a viewer that just loaded (or Layer Off then On) fills the window straight from the virtual belt. Positions come from the clock each frame (no per-frame accumulation), so a throttled background tab re-syncs on return.
- A deleted or next-pass line stays on the belt until it scrolls off; after an edit, a speed change or a window-length change, lines already on screen keep their place and the next new line rejoins the shared belt (a gap can appear once). Switching direction clears the on-screen lines and refills on the new axis.
- The fade mask is on the text window only. No character cap. Font size and the em gap live on `.ticker-text`, not the positioned `.ticker-item`. Vertical pitch uses Style line height as the gap under each cell, same idea as Breaking. Package Appear Fade keeps the belt moving until the opacity transition ends; Cut stops at once.

## Breaking & Ticker desk UI (`cg-news-queue`)
- Breaking and Ticker desk share one queue (`cg-news-queue`): single line + insert position (top / after selected / bottom), textarea Append and Replace all, Load .txt (append, one line per row, blank lines ignored).
- List: drag handle, up/down, Enabled switch, edit, delete, Clear all (confirm).
- Breaking rejects a line over 24 characters and marks 20+ as small. While the layer is really on air, saving an edit offers **Apply now** (same id) or **Next pass** (new id).
- Left column: Background source. Right: queue | timing + background place + text place + Style.
- Breaking timing is seconds each, plus Fade/Cut. Ticker timing is Left / Up, speed, gap, fade on the exit and entry edges, and fade width.
- Text place is Anchor, X/Y, and Height (Breaking) or X / Y / Width / Height in stage pixels from the top left (Ticker, no Anchor). No Align control. Up draws one upright column. Letters and digits stay one cell each.
