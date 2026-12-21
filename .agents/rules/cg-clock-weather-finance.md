---
trigger: glob
description: CG Clock, Weather, and Finance elements payload jsonb, data sources, and desk UI.
globs: "**/src/app/core/domains/cg/cg-clock*, **/src/app/core/domains/cg/cg-weather*, **/src/app/core/domains/cg/cg-finance*"
---

# CG Clock, Weather & Finance Elements

Core CG rules: `.agents/rules/cg-core.md`. Shared Panel/Desk UI: `.agents/rules/cg-panel-ui.md`.

## Clock payload jsonb
- `clock.format` (Angular `DatePipe` name or pattern, including `y年M月d日`), `clock.locale` (`zh-Hant` \| `en`), `clock.timeZone` (IANA, empty = viewer local), `clock.mode` (`live` \| `custom`), `clock.customBaseMs`, `clock.customPushedAtMs`.
- Live ticks the viewer's clock. Custom shows `customBaseMs + (now - customPushedAtMs)` after **Push** (wall clock in the chosen zone).
- Optional `background` (`imageUrl`, `fileName`, `layout`) is a Logo-style image placed independently of the text box. `layout` on the Layer is the text box. `style` is `CgTextPaint` (preset `custom`).

## Weather payload jsonb
- `weather.location` (`name`, `lat`, `lon`), `weather.unitMode` (`alternate` \| `c` \| `f`), `weather.gapHum` / `weather.gapIcon` (em gaps: temperature to humidity, humidity to icon).
- Icons are Fluent Emoji 3D PNGs in `public/icons/cg-weather/`.
- The overlay fetches Open-Meteo current conditions (worldwide, no key) and caches one response per place for 10 minutes.
- `alternate` shows °C / °F by wall-clock minute parity, plus humidity and a condition icon, in one row.
- Same optional `background` and text `style` / `layout` as Clock.

## Clock & Weather desk UI
Right column: Background (optional image, Logo-style Source + Place + Outline + Clear), Text place (Anchor, Align, X / Y), Style (`cg-text-style-editor`), then Clock (format, language, timezone, Live/Custom, datetime + Push) or Weather (place search, unit mode). Background and text are placed separately.

## Finance payload jsonb
- `finance.mode` (`crawl` \| `cycle`), `finance.cycleIds` (catalog ids, cycle only), `finance.secondsPerItem` (same clamp as Breaking), `finance.speed` / `gap` / `fadeLeft` / `fadeRight` / `fadeWidth` (same units as a horizontal Ticker; crawl only), `finance.rise` (`red` \| `green`, red = Hong Kong up).
- Symbols are not typed in: crawl plays `finance.boardIds` from the built-in Hong Kong board (absent on an old row means every name; empty means all off), cycle plays the checked indices and HKD rates. Each quote shows the price, the change versus yesterday's close, and the percent. Quotes are not stored and are not part of `rev`.
- The overlay fetches Tencent quotes (`qt.gtimg.cn`, `Access-Control-Allow-Origin: *`) about once a minute, and Frankfurter mid rates (no key, CORS open) for currencies; a failed fetch keeps the last numbers.
- Crawl uses `tickerBeltPosition` / `tickerBeltSlot` and the Ticker stage-pixel window (default full width along the top). Cycle uses `breakingSlot` and a 9-grid card (default bottom right). Switching mode resets Place.
- Optional `background` is the same image + 9-grid place as Clock; while an image is set, the built-in dark bar and red card turn transparent so the image shows through.
- `payload.transition.duration_ms` is the cycle crossfade only. Text `style` is `CgTextPaint`. No news queue.
