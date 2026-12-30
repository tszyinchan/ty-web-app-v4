import { SUBDOMAINS } from '../../../app.constants';
import {
  CG_FINANCE_BOARD,
  CG_FINANCE_CYCLE,
  CG_FINANCE_CYCLE_DEFAULT_IDS,
} from './cg-finance.catalog';
import { RecordStatus } from '../../models/status.enum';
import {
  CG_BREAKING_HEIGHT_DEFAULT,
  CG_BREAKING_MAX_CHARS,
  CG_BREAKING_WARN_CHARS,
  CG_BREAKING_SECONDS_DEFAULT,
  CG_BREAKING_SECONDS_MAX,
  CG_BREAKING_SECONDS_MIN,
  CG_BREAKING_SLOT_MARGIN_MS,
  CG_BUG_FONT_VH,
  CG_CLOCK_FORMAT_OPTIONS,
  CG_CLOCK_TIMEZONE_LOCAL,
  CG_CUT_DURATION_MS,
  CG_DEFAULT_DURATION_MS,
  CG_DEFAULT_PACKAGE_EDIT_MODE,
  CG_DESKTOP_VIEWPORT,
  CG_EDIT_MODE_STORAGE_PREFIX,
  CG_OVERLAY_CHANNEL_PREFIX,
  CG_OVERLAY_CUE_KIND,
  CG_ELEMENT_CATALOG,
  CG_MAX_DURATION_MS,
  CG_NEWS_FONT_VH,
  CG_PAGE_VIEWPORT,
  CG_SAMPLE_BREAKING_LINES,
  CG_SAMPLE_LOGO_URL,
  CG_SAMPLE_TICKER_LINES,
  CG_STAGE_REFERENCE_HEIGHT_PX,
  CG_STAGE_REFERENCE_WIDTH_PX,
  CG_TICKER_BOX_HEIGHT_DEFAULT,
  CG_TICKER_BOX_MIN,
  CG_TICKER_BOX_WIDTH_DEFAULT,
  CG_TICKER_BOX_Y_DEFAULT,
  CG_SAMPLE_SUBTITLE_LINES,
  CG_LATIN_FONT_ALIASES,
  CG_SUBTITLE_FONT_OPTIONS,
  CG_SUBTITLE_FONT_VH,
  CG_SUBTITLE_SHOW_FONT_VH,
  CG_OVERLAY_TITLE_KIND,
  CG_TEXT_GRADIENT_ANGLE,
  CG_TEXT_WEIGHT_BOLD,
  CG_TEXT_WEIGHT_MEDIUM,
  CG_TEXT_WEIGHT_REGULAR,
  CG_TITLE_VARIANTS,
  CG_TICKER_FADE_WIDTH_DEFAULT,
  CG_TICKER_FADE_WIDTH_MAX,
  CG_TICKER_FADE_WIDTH_MIN,
  CG_TICKER_GAP_DEFAULT,
  CG_TICKER_GAP_MAX,
  CG_TICKER_GAP_MIN,
  CG_TICKER_HEIGHT_DEFAULT,
  CG_TICKER_SPEED_DEFAULT,
  CG_TICKER_SPEED_MAX,
  CG_TICKER_SPEED_MIN,
  CG_TICKER_WIDTH_DEFAULT,
  DEFAULT_BREAKING_LAYOUT,
  DEFAULT_BUG_BACKGROUND_LAYOUT,
  DEFAULT_CLOCK_LAYOUT,
  DEFAULT_FINANCE_CRAWL_LAYOUT,
  DEFAULT_FINANCE_CYCLE_LAYOUT,
  DEFAULT_TICKER_LAYOUT,
  DEFAULT_TITLE_LAYOUT,
  DEFAULT_WEATHER_LAYOUT,
  CgTextWeight,
  CgTitleStyleKey,
  CgTitleVariant,
  CgAnchor,
  CgElementDef,
  CgElementType,
  CgLayerLook,
  CgLayoutUnit,
  CgOutputKind,
  CgPackageEditMode,
  CgPackageLook,
  CgPackageRole,
  CgSubtitlePreset,
  DEFAULT_LOGO_LAYOUT,
  DEFAULT_SUBTITLE_LAYOUT,
} from './cg.constants';
import {
  CgBackground,
  CgBreakingSettings,
  CgClockSettings,
  CgLayer,
  CgNewsInsertAt,
  CgNewsItem,
  CgLayerDraft,
  CgLayerPayload,
  CgLayout,
  CgFinanceSettings,
  CgWeatherSettings,
  CgLogoPayload,
  CgOutputState,
  CgOutputStateCue,
  CgOutputStateTitle,
  CgOverlayCueMessage,
  CgOverlayTitleMessage,
  CgTitleItem,
  CgTitleLive,
  CgTitleSettings,
  CgTitleVariantLayout,
  CgPackage,
  CgPublicOutput,
  CgSubtitleAlign,
  CgSubtitleStyle,
  CgTextPaint,
  CgTickerSettings,
} from './cg.model';
import {
  clampTitleSlot,
  cloneTitleVariantLayout,
  defaultTitleBackgroundLayout,
  defaultTitleStyles,
  defaultTitleVariantLayouts,
  blankTitleAir,
  emptyTitleLive,
  emptyTitleSettings,
  legacyTitleLayoutKey,
  migrateTitleVariant,
  titleVariantDef,
} from './cg-title.util';

/** Which side of the 3x3 grid an Anchor sits on, per axis. */
export type CgAnchorSideX = 'left' | 'center' | 'right';
export type CgAnchorSideY = 'top' | 'center' | 'bottom';

export function anchorSideX(anchor: CgAnchor): CgAnchorSideX {
  switch (anchor) {
    case CgAnchor.TopLeft:
    case CgAnchor.CenterLeft:
    case CgAnchor.BottomLeft:
      return 'left';
    case CgAnchor.TopRight:
    case CgAnchor.CenterRight:
    case CgAnchor.BottomRight:
      return 'right';
    default:
      return 'center';
  }
}

export function anchorSideY(anchor: CgAnchor): CgAnchorSideY {
  switch (anchor) {
    case CgAnchor.TopLeft:
    case CgAnchor.TopCenter:
    case CgAnchor.TopRight:
      return 'top';
    case CgAnchor.BottomLeft:
    case CgAnchor.BottomCenter:
    case CgAnchor.BottomRight:
      return 'bottom';
    default:
      return 'center';
  }
}

/**
 * On a centre axis the item is centred and X / Y is ignored.
 * Shared by CSS and the desk so the two never disagree.
 */
export function anchorIgnoresAxis(anchor: CgAnchor): { x: boolean; y: boolean } {
  return {
    x: anchorSideX(anchor) === 'center',
    y: anchorSideY(anchor) === 'center',
  };
}

const ANCHOR_ORIGIN: Record<CgAnchor, string> = {
  [CgAnchor.TopLeft]: '0 0',
  [CgAnchor.TopCenter]: '50% 0',
  [CgAnchor.TopRight]: '100% 0',
  [CgAnchor.CenterLeft]: '0 50%',
  [CgAnchor.Center]: '50% 50%',
  [CgAnchor.CenterRight]: '100% 50%',
  [CgAnchor.BottomLeft]: '0 100%',
  [CgAnchor.BottomCenter]: '50% 100%',
  [CgAnchor.BottomRight]: '100% 100%',
};

export function createCgPublicToken(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join(
    '',
  );
}

export function createEmptyLogoLayer(sortOrder: number): CgLayerDraft {
  return {
    clientId: `temp-${crypto.randomUUID()}`,
    element_type: CgElementType.Logo,
    public_token: createCgPublicToken(),
    name: '',
    layout: { ...DEFAULT_LOGO_LAYOUT },
    payload: emptyLogoPayload(CG_SAMPLE_LOGO_URL),
    visible: true,
    look: CgLayerLook.Color,
    sort_order: sortOrder,
    status: RecordStatus.Active,
  };
}

export function createEmptySubtitleLayer(sortOrder: number): CgLayerDraft {
  return {
    clientId: `temp-${crypto.randomUUID()}`,
    element_type: CgElementType.Subtitle,
    public_token: createCgPublicToken(),
    name: '',
    layout: { ...DEFAULT_SUBTITLE_LAYOUT },
    payload: emptySubtitlePayload([...CG_SAMPLE_SUBTITLE_LINES], 0, undefined, {
      preset: CgSubtitlePreset.News,
      textAlign: 'center',
    }),
    visible: true,
    look: CgLayerLook.Color,
    sort_order: sortOrder,
    status: RecordStatus.Active,
  };
}

function createEmptyBugLayer(
  type: CgElementType.Clock | CgElementType.Weather,
  sortOrder: number,
  layout: CgLayout,
): CgLayerDraft {
  return {
    clientId: `temp-${crypto.randomUUID()}`,
    element_type: type,
    public_token: createCgPublicToken(),
    name: '',
    layout: { ...layout },
    payload:
      type === CgElementType.Clock
        ? emptyClockPayload()
        : emptyWeatherPayload(),
    visible: true,
    look: CgLayerLook.Color,
    sort_order: sortOrder,
    status: RecordStatus.Active,
  };
}

export function createEmptyLayer(
  type: CgElementType,
  sortOrder: number,
): CgLayerDraft | null {
  if (type === CgElementType.Logo) return createEmptyLogoLayer(sortOrder);
  if (type === CgElementType.Subtitle) {
    return createEmptySubtitleLayer(sortOrder);
  }
  if (type === CgElementType.Clock) {
    return createEmptyBugLayer(type, sortOrder, { ...DEFAULT_CLOCK_LAYOUT });
  }
  if (type === CgElementType.Weather) {
    return createEmptyBugLayer(type, sortOrder, { ...DEFAULT_WEATHER_LAYOUT });
  }
  if (type === CgElementType.Breaking) {
    return createEmptyNewsLayer(type, sortOrder, { ...DEFAULT_BREAKING_LAYOUT });
  }
  if (type === CgElementType.Ticker) {
    return createEmptyNewsLayer(type, sortOrder, { ...DEFAULT_TICKER_LAYOUT });
  }
  if (type === CgElementType.Title) {
    return createEmptyTitleLayer(sortOrder);
  }
  if (type === CgElementType.Finance) {
    return createEmptyFinanceLayer(sortOrder, 'crawl');
  }
  return null;
}

function createEmptyFinanceLayer(
  sortOrder: number,
  mode: 'crawl' | 'cycle',
): CgLayerDraft {
  return {
    clientId: `temp-${crypto.randomUUID()}`,
    element_type: CgElementType.Finance,
    public_token: createCgPublicToken(),
    name: '',
    layout:
      mode === 'cycle'
        ? { ...DEFAULT_FINANCE_CYCLE_LAYOUT }
        : { ...DEFAULT_FINANCE_CRAWL_LAYOUT },
    payload: emptyFinancePayload(mode),
    visible: true,
    look: CgLayerLook.Color,
    sort_order: sortOrder,
    status: RecordStatus.Active,
  };
}

function createEmptyTitleLayer(sortOrder: number): CgLayerDraft {
  return {
    clientId: `temp-${crypto.randomUUID()}`,
    element_type: CgElementType.Title,
    public_token: createCgPublicToken(),
    name: '',
    layout: { ...DEFAULT_TITLE_LAYOUT },
    payload: emptyTitlePayload(),
    visible: true,
    look: CgLayerLook.Color,
    sort_order: sortOrder,
    status: RecordStatus.Active,
  };
}

function createEmptyNewsLayer(
  type: CgElementType.Breaking | CgElementType.Ticker,
  sortOrder: number,
  layout: CgLayout,
): CgLayerDraft {
  return {
    clientId: `temp-${crypto.randomUUID()}`,
    element_type: type,
    public_token: createCgPublicToken(),
    name: '',
    layout: { ...layout },
    payload:
      type === CgElementType.Breaking
        ? emptyBreakingPayload()
        : emptyTickerPayload(),
    visible: true,
    look: CgLayerLook.Color,
    sort_order: sortOrder,
    status: RecordStatus.Active,
  };
}

export function defaultBugStyle(): CgSubtitleStyle {
  return {
    preset: CgSubtitlePreset.Custom,
    fontSize: CG_BUG_FONT_VH,
    fontWeight: CG_TEXT_WEIGHT_BOLD,
    color: '#ffffff',
    letterSpacing: 0.02,
    lineHeight: 1.1,
    scaleX: 1,
    scaleY: 1,
    borderWidth: 0.08,
    borderColor: '#000000',
    shadowDistance: 0,
    shadowRadius: 2,
    shadowAngle: 135,
    shadowColor: '#000000',
    textAlign: 'right',
  };
}

export function emptyClockSettings(): CgClockSettings {
  return {
    format: 'HH:mm:ss',
    locale: 'zh-Hant',
    timeZone: 'Asia/Hong_Kong',
    mode: 'live',
    customBaseMs: null,
    customPushedAtMs: null,
  };
}

export function emptyWeatherSettings(): CgWeatherSettings {
  return {
    location: { name: 'Hong Kong', lat: 22.3193, lon: 114.1694 },
    unitMode: 'alternate',
    gapHum: 0.45,
    gapIcon: 0.35,
  };
}

export function emptyClockPayload(): CgLayerPayload {
  return {
    ...emptyLogoPayload(),
    style: defaultBugStyle(),
    clock: emptyClockSettings(),
  };
}

export function emptyWeatherPayload(): CgLayerPayload {
  return {
    ...emptyLogoPayload(),
    style: defaultBugStyle(),
    weather: emptyWeatherSettings(),
  };
}

export function defaultFinanceStyle(): CgSubtitleStyle {
  return {
    ...defaultTickerStyle(),
    fontSize: 2.4,
    letterSpacing: 0.02,
  };
}

export function emptyFinanceSettings(): CgFinanceSettings {
  return {
    mode: 'crawl',
    boardIds: CG_FINANCE_BOARD.map((item) => item.id),
    cycleIds: [...CG_FINANCE_CYCLE_DEFAULT_IDS],
    secondsPerItem: CG_BREAKING_SECONDS_DEFAULT,
    speed: CG_TICKER_SPEED_DEFAULT,
    gap: CG_TICKER_GAP_DEFAULT,
    fadeLeft: true,
    fadeRight: true,
    fadeWidth: CG_TICKER_FADE_WIDTH_DEFAULT,
    rise: 'red',
  };
}

export function emptyFinancePayload(
  mode: 'crawl' | 'cycle' = 'crawl',
): CgLayerPayload {
  return {
    ...emptyLogoPayload(),
    style: defaultFinanceStyle(),
    finance: { ...emptyFinanceSettings(), mode, cycleIds: [...CG_FINANCE_CYCLE_DEFAULT_IDS] },
    transition: { duration_ms: CG_DEFAULT_DURATION_MS },
  };
}

export function newsCharCount(text: string): number {
  return [...text].length;
}

export function breakingTextIsTight(text: string): boolean {
  const count = newsCharCount(text);
  return count >= CG_BREAKING_WARN_CHARS && count <= CG_BREAKING_MAX_CHARS;
}

export function createNewsItem(text: string, enabled = true): CgNewsItem {
  return { id: crypto.randomUUID(), text, enabled };
}

export function emptyBreakingSettings(): CgBreakingSettings {
  return { secondsPerItem: CG_BREAKING_SECONDS_DEFAULT };
}

export function emptyTickerSettings(): CgTickerSettings {
  return {
    direction: 'horizontal',
    speed: CG_TICKER_SPEED_DEFAULT,
    gap: CG_TICKER_GAP_DEFAULT,
    fadeLeft: false,
    fadeRight: false,
    fadeWidth: CG_TICKER_FADE_WIDTH_DEFAULT,
  };
}

export function defaultBreakingStyle(): CgSubtitleStyle {
  return {
    preset: CgSubtitlePreset.Custom,
    fontSize: CG_NEWS_FONT_VH,
    fontWeight: CG_TEXT_WEIGHT_BOLD,
    color: '#ffffff',
    letterSpacing: 0.02,
    lineHeight: 1.05,
    scaleX: 1,
    scaleY: 1,
    borderWidth: 0.08,
    borderColor: '#000000',
    shadowDistance: 0,
    shadowRadius: 2,
    shadowAngle: 135,
    shadowColor: '#000000',
    textAlign: 'center',
  };
}

export function defaultTickerStyle(): CgSubtitleStyle {
  return {
    ...defaultBreakingStyle(),
    lineHeight: 1,
    letterSpacing: 0.04,
    textAlign: 'left',
  };
}

export function emptyBreakingPayload(): CgLayerPayload {
  return {
    ...emptyLogoPayload(),
    items: CG_SAMPLE_BREAKING_LINES.map((text) => createNewsItem(text)),
    style: defaultBreakingStyle(),
    breaking: emptyBreakingSettings(),
  };
}

export function emptyTitlePayload(): CgLayerPayload {
  return {
    ...emptyLogoPayload(),
    title: emptyTitleSettings(),
  };
}

export function emptyTickerPayload(): CgLayerPayload {
  return {
    ...emptyLogoPayload(),
    items: CG_SAMPLE_TICKER_LINES.map((text) => createNewsItem(text)),
    style: defaultTickerStyle(),
    ticker: emptyTickerSettings(),
  };
}

/** Blank lines are dropped. Over-limit lines (Breaking only) are reported, not loaded. */
export function parseNewsLines(
  raw: string,
  maxChars: number | null,
): { accepted: string[]; skipped: number[] } {
  const accepted: string[] = [];
  const skipped: number[] = [];
  raw
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .forEach((line, index) => {
      const text = line.trim();
      if (!text) return;
      if (maxChars != null && newsCharCount(text) > maxChars) {
        skipped.push(index + 1);
        return;
      }
      accepted.push(text);
    });
  return { accepted, skipped };
}

export function newsSkipMessage(skipped: readonly number[], maxChars: number): string {
  if (skipped.length === 0) return '';
  const shown = skipped.slice(0, 12).join(', ');
  const more = skipped.length > 12 ? ` +${skipped.length - 12}` : '';
  const noun = skipped.length === 1 ? 'line' : 'lines';
  return `Skipped ${skipped.length} ${noun} (over ${maxChars} characters): ${shown}${more}`;
}

export function insertNewsItems(
  items: readonly CgNewsItem[],
  incoming: readonly CgNewsItem[],
  at: CgNewsInsertAt,
  selectedId: string | null,
): CgNewsItem[] {
  if (at === 'top') return [...incoming, ...items];
  if (at === 'after') {
    const index = selectedId
      ? items.findIndex((item) => item.id === selectedId)
      : -1;
    if (index >= 0) {
      return [
        ...items.slice(0, index + 1),
        ...incoming,
        ...items.slice(index + 1),
      ];
    }
  }
  return [...items, ...incoming];
}

/** `now` keeps the id (on-air copy updates). `next` retires it so the copy finishes. */
export function editNewsItem(
  items: readonly CgNewsItem[],
  id: string,
  text: string,
  mode: 'now' | 'next',
): CgNewsItem[] {
  return items.map((item) => {
    if (item.id !== id) return item;
    if (mode === 'next') return { ...item, id: crypto.randomUUID(), text };
    return { ...item, text };
  });
}

export function newsItemsKey(items: readonly CgNewsItem[] | undefined): string {
  return (items ?? [])
    .map((item) => `${item.id}\u0001${item.enabled ? '1' : '0'}\u0001${item.text}`)
    .join('\n');
}

/** Enabled, non-blank lines in queue order — the Breaking / Ticker rotation. */
export function playableNewsItems(
  items: readonly CgNewsItem[] | undefined,
): CgNewsItem[] {
  return (items ?? []).filter((item) => item.enabled && item.text.trim());
}

/**
 * Breaking plays on the shared wall clock: slot `n` covers
 * `[n × seconds, (n + 1) × seconds)` since the Unix epoch, and shows the
 * `n mod count`-th playable line. Every viewer (OBS, browser, Panel) with the
 * same queue shows the same line and swaps on the same boundary.
 */
export function breakingSlot(nowMs: number, secondsPerItem: number): number {
  return Math.floor(nowMs / (secondsPerItem * 1000));
}

export function breakingItemAt(
  items: readonly CgNewsItem[] | undefined,
  slot: number,
): CgNewsItem | null {
  const playable = playableNewsItems(items);
  if (playable.length === 0) return null;
  return playable[modIndex(slot, playable.length)] ?? null;
}

/** Delay until just after the next slot boundary. */
export function msToNextBreakingSlot(nowMs: number, secondsPerItem: number): number {
  const slotMs = secondsPerItem * 1000;
  return slotMs - (nowMs % slotMs) + CG_BREAKING_SLOT_MARGIN_MS;
}

/**
 * Ticker belt travel in Stage px since the Unix epoch (shared by every viewer).
 * `spanPx` is stage width when the belt moves left, stage height when it moves up.
 */
export function tickerBeltPosition(
  nowMs: number,
  speedPercent: number,
  spanPx: number = CG_STAGE_REFERENCE_WIDTH_PX,
): number {
  const span = spanPx > 0 ? spanPx : CG_STAGE_REFERENCE_WIDTH_PX;
  return (nowMs / 1000) * span * (speedPercent / 100);
}

export type TickerBeltEdge = 'left-from' | 'right-past';

/**
 * A slot on the virtual endless belt: the playable lines in queue order, each
 * `widths[i]` px wide (gap included), entering at the window's right edge.
 * `left-from`: first slot whose left edge is at or after `limitX`.
 * `right-past`: first slot whose right edge is past `limitX` (fill a window).
 * Returns the line index and its current left edge.
 */
export function tickerBeltSlot(
  widths: readonly number[],
  belt: number,
  windowWidth: number,
  limitX: number,
  edge: TickerBeltEdge,
): { index: number; x: number } | null {
  const period = widths.reduce((sum, width) => sum + width, 0);
  if (!(period > 0) || widths.some((width) => !(width > 0))) return null;
  const offset = ((belt % period) + period) % period;
  let cycle = Math.floor((limitX - windowWidth + offset) / period) - 1;
  for (let guard = 0; guard < 4; guard += 1, cycle += 1) {
    let x = windowWidth + cycle * period - offset;
    for (let index = 0; index < widths.length; index += 1) {
      const width = widths[index];
      const hit = edge === 'left-from' ? x >= limitX : x + width > limitX;
      if (hit) return { index, x };
      x += width;
    }
  }
  return null;
}

function modIndex(value: number, length: number): number {
  return ((value % length) + length) % length;
}

export function clampBreakingSeconds(raw: unknown): number {
  const value = toOptionalNumber(raw);
  const rounded = value == null ? CG_BREAKING_SECONDS_DEFAULT : Math.round(value);
  return Math.min(CG_BREAKING_SECONDS_MAX, Math.max(CG_BREAKING_SECONDS_MIN, rounded));
}

export function clampTickerSpeed(raw: unknown): number {
  return clampRange(raw, CG_TICKER_SPEED_DEFAULT, CG_TICKER_SPEED_MIN, CG_TICKER_SPEED_MAX);
}

export function clampTickerGap(raw: unknown): number {
  return clampRange(raw, CG_TICKER_GAP_DEFAULT, CG_TICKER_GAP_MIN, CG_TICKER_GAP_MAX);
}

export function clampTickerFadeWidth(raw: unknown): number {
  return clampRange(
    raw,
    CG_TICKER_FADE_WIDTH_DEFAULT,
    CG_TICKER_FADE_WIDTH_MIN,
    CG_TICKER_FADE_WIDTH_MAX,
  );
}

export function clampTickerBox(
  axis: 'x' | 'y' | 'width' | 'height',
  raw: unknown,
): number {
  if (axis === 'x') {
    return clampRange(raw, 0, -CG_STAGE_REFERENCE_WIDTH_PX, CG_STAGE_REFERENCE_WIDTH_PX);
  }
  if (axis === 'y') {
    return clampRange(
      raw,
      CG_TICKER_BOX_Y_DEFAULT,
      -CG_STAGE_REFERENCE_HEIGHT_PX,
      CG_STAGE_REFERENCE_HEIGHT_PX,
    );
  }
  if (axis === 'width') {
    return clampRange(
      raw,
      CG_TICKER_BOX_WIDTH_DEFAULT,
      CG_TICKER_BOX_MIN,
      CG_STAGE_REFERENCE_WIDTH_PX,
    );
  }
  return clampRange(
    raw,
    CG_TICKER_BOX_HEIGHT_DEFAULT,
    CG_TICKER_BOX_MIN,
    CG_STAGE_REFERENCE_HEIGHT_PX,
  );
}

function clampRange(raw: unknown, fallback: number, min: number, max: number): number {
  const value = toOptionalNumber(raw);
  if (value == null) return fallback;
  return Math.min(max, Math.max(min, value));
}

export function emptyLogoPayload(imageUrl = '', fileName?: string): CgLayerPayload {
  return {
    imageUrl,
    lines: [],
    index: null,
    cursor: 0,
    style: { preset: CgSubtitlePreset.News },
    transition: { duration_ms: CG_DEFAULT_DURATION_MS },
    ...(fileName ? { fileName } : {}),
  };
}

export function emptySubtitlePayload(
  lines: string[],
  index: number | null,
  cursor?: number,
  style?: CgSubtitleStyle,
  transitionMs?: unknown,
): CgLayerPayload {
  return {
    imageUrl: '',
    lines: [...lines],
    index,
    cursor: clampSubtitleCursor(lines, cursor ?? index ?? 0),
    style: normalizeSubtitleStyle(style),
    transition: { duration_ms: normalizeDurationMs(transitionMs) },
  };
}

export function parseSubtitleScript(raw: string): string[] {
  if (looksLikeSrt(raw)) return parseSubtitleSrt(raw);
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

const SRT_TIME =
  /^\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}\s*-->\s*\d{1,2}:\d{2}:\d{2}/m;
const SRT_INDEX = /^\d+$/;

export function looksLikeSrt(raw: string): boolean {
  return SRT_TIME.test(raw);
}

export function parseSubtitleSrt(raw: string): string[] {
  const body = raw
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/^WEBVTT[^\n]*\n+/i, '');
  const blocks = body.split(/\n{2,}/);
  const lines: string[] = [];
  for (const block of blocks) {
    const parts = block
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
    if (parts.length === 0) continue;
    if (/^NOTE\b/i.test(parts[0]) || /^STYLE\b/i.test(parts[0])) continue;
    let start = 0;
    if (SRT_INDEX.test(parts[0])) start += 1;
    if (start < parts.length && SRT_TIME.test(parts[start])) start += 1;
    const cue = parts
      .slice(start)
      .map(stripSrtMarkup)
      .filter((line) => line.length > 0)
      .join('\n')
      .trim();
    if (cue) lines.push(cue);
  }
  return lines;
}

function stripSrtMarkup(line: string): string {
  return line
    .replace(/<[^>]+>/g, '')
    .replace(/\{[^}]+\}/g, '')
    .replace(/&nbsp;/gi, ' ')
    .trim();
}

export function subtitleLine(payload: CgLayerPayload): string {
  const index = payload.index;
  if (index == null || index < 0) return '';
  return payload.lines[index] ?? '';
}

export function cueSubtitleIndex(
  lines: string[],
  current: number | null,
  direction: 1 | -1,
  cursor = 0,
): { index: number | null; cursor: number } {
  if (lines.length === 0) return { index: null, cursor: 0 };
  const held = clampSubtitleCursor(lines, cursor);
  if (current == null) {
    if (direction < 0) return { index: held, cursor: held };
    const next = held + 1;
    if (next >= lines.length) return { index: null, cursor: held };
    return { index: next, cursor: next };
  }
  const next = current + direction;
  if (next < 0) return { index: 0, cursor: 0 };
  if (next >= lines.length) return { index: null, cursor: current };
  return { index: next, cursor: next };
}

export function clampSubtitleCursor(lines: string[], cursor: number): number {
  if (lines.length === 0) return 0;
  if (!Number.isFinite(cursor)) return 0;
  return Math.min(lines.length - 1, Math.max(0, Math.round(cursor)));
}

export function packageRoleLabel(role: CgPackageRole): string {
  return role === CgPackageRole.Source ? 'Source' : 'Channel';
}

export function elementDef(type: CgElementType): CgElementDef | undefined {
  return CG_ELEMENT_CATALOG.find((item) => item.type === type);
}

export function elementLabel(type: CgElementType): string {
  return elementDef(type)?.label ?? type;
}

/** Tile / title: custom name if set, else Element label (Logo, Subtitle…). */
export function layerDisplayName(
  layer: Pick<CgLayerDraft, 'name' | 'element_type'>,
): string {
  const custom = layer.name?.trim();
  return custom || elementLabel(layer.element_type);
}

/**
 * Layer content for a copy. New token is the caller's job.
 * Subtitle cue is blank. Title cards and the Live bar start off.
 */
export function copiedLayerPayload(source: CgLayerDraft): CgLayerPayload {
  const payload = normalizeLayerPayload(
    source.element_type,
    structuredClone(source.payload),
  );
  if (source.element_type === CgElementType.Subtitle) {
    return emptySubtitlePayload(
      payload.lines,
      null,
      payload.cursor,
      payload.style,
      payload.transition?.duration_ms,
    );
  }
  if (source.element_type === CgElementType.Title && payload.title) {
    return { ...payload, title: blankTitleAir(payload.title) };
  }
  return payload;
}

/**
 * A new draft row, same path as adding an Element, filled from `source`.
 * On, no DB id yet. Name is the tile name plus " copy".
 */
export function duplicateLayerDraft(
  source: CgLayerDraft,
  sortOrder: number,
): CgLayerDraft {
  return {
    clientId: `temp-${crypto.randomUUID()}`,
    element_type: source.element_type,
    public_token: createCgPublicToken(),
    name: `${layerDisplayName(source)} copy`,
    layout: structuredClone(source.layout),
    payload: copiedLayerPayload(source),
    visible: true,
    look: normalizeLayerLook(source.look),
    sort_order: sortOrder,
    status: source.status,
  };
}

export function isLogoPayload(payload: unknown): payload is CgLogoPayload {
  return (
    typeof payload === 'object' &&
    payload !== null &&
    'imageUrl' in payload &&
    typeof (payload as { imageUrl: unknown }).imageUrl === 'string'
  );
}

export function normalizeDurationMs(raw: unknown): number {
  const value = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(value)) return CG_DEFAULT_DURATION_MS;
  const rounded = Math.round(value);
  if (rounded <= CG_CUT_DURATION_MS) return CG_CUT_DURATION_MS;
  if (rounded > CG_MAX_DURATION_MS) return CG_MAX_DURATION_MS;
  return rounded;
}

export function isCgCut(durationMs: unknown): boolean {
  return normalizeDurationMs(durationMs) === CG_CUT_DURATION_MS;
}

export function normalizeLook(raw: unknown): CgPackageLook {
  return raw === CgPackageLook.Mono ? CgPackageLook.Mono : CgPackageLook.Color;
}

export function isCgMono(look: unknown): boolean {
  return normalizeLook(look) === CgPackageLook.Mono;
}

export function normalizeLayerLook(raw: unknown): CgLayerLook {
  if (raw === CgLayerLook.Mono) return CgLayerLook.Mono;
  // Legacy `inherit` and anything else → Color. Package Look is the master
  // bus (Package B&W greys every Layer); Layer only picks Color vs B&W.
  return CgLayerLook.Color;
}

export function layerIsMono(
  layerLook: unknown,
  packageLook: unknown,
): boolean {
  if (isCgMono(packageLook)) return true;
  return normalizeLayerLook(layerLook) === CgLayerLook.Mono;
}

/** Subtitle cue / inner fade. Host On/Off still uses Package duration_ms. */
export function innerDurationMs(payload: Pick<CgLayerPayload, 'transition'>): number {
  return normalizeDurationMs(payload.transition?.duration_ms);
}

export function normalizeSubtitlePreset(raw: unknown): CgSubtitlePreset {
  if (raw === CgSubtitlePreset.Show) return CgSubtitlePreset.Show;
  if (raw === CgSubtitlePreset.Custom) return CgSubtitlePreset.Custom;
  return CgSubtitlePreset.News;
}

export function normalizeSubtitleStyle(raw: unknown): CgSubtitleStyle {
  const value = asRecord(raw);
  const preset = normalizeSubtitlePreset(value['preset']);
  const style: CgSubtitleStyle = { preset };

  const fontFamily = asString(value['fontFamily']);
  if (fontFamily) style.fontFamily = fontFamily;

  const fontSize = toOptionalNumber(value['fontSize']);
  if (fontSize != null && fontSize > 0) style.fontSize = fontSize;

  const scaleY = toOptionalNumber(value['scaleY']);
  if (scaleY != null && scaleY > 0) style.scaleY = scaleY;

  const scaleX = toOptionalNumber(value['scaleX']);
  if (scaleX != null && scaleX > 0) style.scaleX = scaleX;

  const color = asString(value['color']);
  if (color) style.color = color;

  const borderWidth = toOptionalNumber(value['borderWidth']);
  if (borderWidth != null && borderWidth >= 0) style.borderWidth = borderWidth;

  const borderColor = asString(value['borderColor']);
  if (borderColor) style.borderColor = borderColor;

  const shadowAngle = toOptionalNumber(value['shadowAngle']);
  if (shadowAngle != null) style.shadowAngle = shadowAngle;

  const shadowDistance = toOptionalNumber(value['shadowDistance']);
  if (shadowDistance != null && shadowDistance >= 0) style.shadowDistance = shadowDistance;

  const shadowRadius = toOptionalNumber(value['shadowRadius']);
  if (shadowRadius != null && shadowRadius >= 0) style.shadowRadius = shadowRadius;

  const shadowColor = asString(value['shadowColor']);
  if (shadowColor) style.shadowColor = shadowColor;

  const letterSpacing = toOptionalNumber(value['letterSpacing']);
  if (letterSpacing != null) style.letterSpacing = letterSpacing;

  const lineHeight = toOptionalNumber(value['lineHeight']);
  if (lineHeight != null && lineHeight > 0) style.lineHeight = lineHeight;

  const textAlign = asString(value['textAlign']);
  if (textAlign === 'left' || textAlign === 'center' || textAlign === 'right') {
    style.textAlign = textAlign;
  }

  const fontWeight = asTextWeight(value['fontWeight']);
  if (fontWeight != null) style.fontWeight = fontWeight;
  if (value['italic'] === true) style.italic = true;
  if (value['underline'] === true) style.underline = true;
  if (value['strike'] === true) style.strike = true;

  const gradientTo = asString(value['gradientTo']);
  if (gradientTo) style.gradientTo = gradientTo;
  const gradientAngle = toOptionalNumber(value['gradientAngle']);
  if (gradientAngle != null) style.gradientAngle = gradientAngle;

  return style;
}

export function subtitlePresetOf(payload: CgLayerPayload): CgSubtitlePreset {
  return normalizeSubtitlePreset(payload.style?.preset);
}

export function subtitleStyleOf(payload: CgLayerPayload): CgSubtitleStyle {
  return normalizeSubtitleStyle(payload.style);
}

export function subtitleTextParts(
  text: string,
): ReadonlyArray<{ text: string; latin: boolean }> {
  const parts: { text: string; latin: boolean }[] = [];
  const re = /([A-Za-z0-9][A-Za-z0-9 .,'’\-:/!?&@#%+()]*)/g;
  let last = 0;
  let match: RegExpExecArray | null = re.exec(text);
  while (match !== null) {
    if (match.index > last) {
      parts.push({ text: text.slice(last, match.index), latin: false });
    }
    parts.push({ text: match[1], latin: true });
    last = match.index + match[0].length;
    match = re.exec(text);
  }
  if (last < text.length) {
    parts.push({ text: text.slice(last), latin: false });
  }
  return parts.length > 0 ? parts : [{ text, latin: false }];
}

export function normalizePackage(raw: unknown): CgPackage | null {
  const value = asRecord(raw);
  const id = asString(value['tb_tyapp_cgpk_id']);
  const token = asString(value['public_token']);
  const userId = asString(value['user_id']);
  if (!id || !token || !userId) return null;

  return {
    tb_tyapp_cgpk_id: id,
    tb_tyapp_cgpk_seq_no:
      toOptionalNumber(value['tb_tyapp_cgpk_seq_no']) ?? undefined,
    user_id: userId,
    name: asString(value['name']),
    role:
      value['role'] === CgPackageRole.Source
        ? CgPackageRole.Source
        : CgPackageRole.Channel,
    public_token: token,
    duration_ms: normalizeDurationMs(value['duration_ms']),
    look: normalizeLook(value['look']),
    status:
      value['status'] === RecordStatus.Inactive
        ? RecordStatus.Inactive
        : RecordStatus.Active,
    created_at: asString(value['created_at']) || undefined,
    updated_at: asString(value['updated_at']) || undefined,
    deleted_at: asString(value['deleted_at']) || null,
  };
}

export function normalizeLayout(raw: unknown): CgLayout {
  const value = asRecord(raw);
  const unit =
    value['unit'] === CgLayoutUnit.Pixel
      ? CgLayoutUnit.Pixel
      : CgLayoutUnit.Percent;
  const anchor = isAnchor(value['anchor'])
    ? value['anchor']
    : CgAnchor.TopLeft;
  return {
    x: toFiniteNumber(value['x'], DEFAULT_LOGO_LAYOUT.x),
    y: toFiniteNumber(value['y'], DEFAULT_LOGO_LAYOUT.y),
    unit,
    anchor,
    scale: toFiniteNumber(value['scale'], DEFAULT_LOGO_LAYOUT.scale),
    width: toOptionalNumber(value['width']),
    height: toOptionalNumber(value['height']),
  };
}

export function normalizeLogoPayload(raw: unknown): CgLayerPayload {
  if (isLogoPayload(raw)) {
    const imageUrl = raw.imageUrl.trim();
    // Drop leftover data: URLs so a later Save cannot re-embed them.
    // Overlay polls this row forever; bytes belong in Storage, not payload.
    if (isEmbeddedImageUrl(imageUrl)) {
      return emptyLogoPayload();
    }
    const fileName =
      'fileName' in raw && typeof raw.fileName === 'string'
        ? raw.fileName.trim()
        : '';
    return emptyLogoPayload(imageUrl, fileName || undefined);
  }
  return emptyLogoPayload();
}

export function normalizeSubtitlePayload(raw: unknown): CgLayerPayload {
  const value = asRecord(raw);
  const fromLines = Array.isArray(value['lines'])
    ? value['lines']
        .filter((line): line is string => typeof line === 'string')
        .map((line) => line.trim())
        .filter((line) => line.length > 0)
    : [];
  // Stored `lines` already one cue per element (a cue may contain `\n`).
  // Do not re-parse — that would split dual-line SRT cues and desync index.
  const lines =
    fromLines.length > 0
      ? fromLines
      : parseSubtitleScript(asString(value['text']));
  const rawIndex = value['index'];
  let index: number | null = null;
  if (typeof rawIndex === 'number' && Number.isFinite(rawIndex)) {
    index = Math.round(rawIndex);
  }
  if (index != null && (index < 0 || index >= lines.length)) {
    index = lines.length > 0 ? 0 : null;
  }
  if (index == null && lines.length > 0 && rawIndex !== null) {
    index = 0;
  }
  if (rawIndex === null) index = null;
  const rawCursor = value['cursor'];
  const cursorSource =
    typeof rawCursor === 'number' && Number.isFinite(rawCursor)
      ? rawCursor
      : (index ?? 0);
  const styleRaw = asRecord(value['style']);
  const transitionRaw = asRecord(value['transition']);
  return emptySubtitlePayload(
    lines,
    index,
    cursorSource,
    normalizeSubtitleStyle(styleRaw),
    transitionRaw['duration_ms'],
  );
}

export function layerToDraft(layer: CgLayer): CgLayerDraft {
  return {
    clientId: layer.tb_tyapp_cgly_id,
    tb_tyapp_cgly_id: layer.tb_tyapp_cgly_id,
    element_type: layer.element_type,
    public_token: layer.public_token,
    name: layer.name,
    layout: normalizeLayout(layer.layout),
    payload: normalizeLayerPayload(layer.element_type, layer.payload),
    visible: layer.visible,
    look: normalizeLayerLook(layer.look),
    sort_order: layer.sort_order,
    status: layer.status,
  };
}

export function normalizeLayer(raw: unknown): CgLayer | null {
  const value = asRecord(raw);
  const id = asString(value['tb_tyapp_cgly_id']);
  const packageId = asString(value['package_id']);
  const token = asString(value['public_token']);
  if (!id || !packageId || !token) return null;

  const elementType = parseElementType(value['element_type']);
  if (!elementType) return null;

  return {
    tb_tyapp_cgly_id: id,
    tb_tyapp_cgly_seq_no:
      toOptionalNumber(value['tb_tyapp_cgly_seq_no']) ?? undefined,
    package_id: packageId,
    element_type: elementType,
    public_token: token,
    name: asString(value['name']),
    layout: normalizeLayout(value['layout']),
    payload: normalizeLayerPayload(elementType, value['payload']),
    visible: value['visible'] !== false,
    look: normalizeLayerLook(value['look']),
    sort_order: toFiniteNumber(value['sort_order'], 0),
    status:
      value['status'] === RecordStatus.Inactive
        ? RecordStatus.Inactive
        : RecordStatus.Active,
    created_at: asString(value['created_at']) || undefined,
    updated_at: asString(value['updated_at']) || undefined,
    deleted_at: asString(value['deleted_at']) || null,
  };
}

export function normalizePublicOutput(raw: unknown): CgPublicOutput | null {
  const value = asRecord(raw);
  const layersRaw = value['layers'];
  const layers = Array.isArray(layersRaw)
    ? layersRaw
        .map((row) => normalizeLayer(row))
        .filter((layer): layer is CgLayer => layer !== null)
    : [];

  const packageName =
    asString(value['packageName']) || asString(value['package_name']);
  if (!packageName && layers.length === 0 && !asString(value['kind'])) {
    return null;
  }

  return {
    kind:
      value['kind'] === CgOutputKind.Layer
        ? CgOutputKind.Layer
        : CgOutputKind.Package,
    packageName,
    packageRole:
      value['packageRole'] === CgPackageRole.Source ||
      value['package_role'] === CgPackageRole.Source
        ? CgPackageRole.Source
        : CgPackageRole.Channel,
    durationMs: normalizeDurationMs(
      value['durationMs'] ?? value['duration_ms'],
    ),
    look: normalizeLook(value['look']),
    layers,
    rev: asString(value['rev']) || undefined,
  };
}

/** Safety-poll state: content `rev` + each Layer's cue. `null` = unusable. */
export function normalizeOutputState(raw: unknown): CgOutputState | null {
  const value = asRecord(raw);
  const rev = asString(value['rev']);
  if (!rev) return null;
  const cuesRaw = value['cues'];
  const cues: CgOutputStateCue[] = [];
  if (Array.isArray(cuesRaw)) {
    for (const row of cuesRaw) {
      const cue = asRecord(row);
      const id = asString(cue['id']);
      const cursor = cue['cursor'];
      const index = cue['index'];
      // Logo Layers have no cue — only subtitle rows carry a numeric cursor.
      if (!id || typeof cursor !== 'number' || !Number.isFinite(cursor)) {
        continue;
      }
      if (index !== null && (typeof index !== 'number' || !Number.isFinite(index))) {
        continue;
      }
      cues.push({ id, index, cursor });
    }
  }
  const titlesRaw = value['titles'];
  const titles: CgOutputStateTitle[] = [];
  if (Array.isArray(titlesRaw)) {
    for (const row of titlesRaw) {
      const title = asRecord(row);
      const id = asString(title['id']);
      if (!id) continue;
      const onAirRaw = title['onAir'];
      const onAir = Array.isArray(onAirRaw)
        ? onAirRaw.map((item) => asString(item)).filter((item) => item.length > 0)
        : [];
      titles.push({ id, onAir, liveOn: title['liveOn'] === true });
    }
  }
  return { rev, cues, titles };
}

function normalizeBackground(raw: unknown): CgBackground | undefined {
  const value = asRecord(raw);
  const imageUrl = asString(value['imageUrl']).trim();
  if (!imageUrl || isEmbeddedImageUrl(imageUrl)) return undefined;
  const fileName = asString(value['fileName']).trim();
  return {
    imageUrl,
    ...(fileName ? { fileName } : {}),
    layout: normalizeLayout(value['layout'] ?? { ...DEFAULT_BUG_BACKGROUND_LAYOUT }),
  };
}

function normalizeClockSettings(raw: unknown): CgClockSettings {
  const value = asRecord(raw);
  const base = emptyClockSettings();
  const format = asString(value['format']);
  const locale = value['locale'] === 'en' ? 'en' : 'zh-Hant';
  const timeZoneRaw = asString(value['timeZone']);
  const knownZone =
    timeZoneRaw === CG_CLOCK_TIMEZONE_LOCAL ||
    timeZoneRaw === 'UTC' ||
    /^[A-Za-z_]+\/[A-Za-z0-9_+-]+$/.test(timeZoneRaw);
  const mode = value['mode'] === 'custom' ? 'custom' : 'live';
  const baseMs = toOptionalNumber(value['customBaseMs']);
  const pushedMs = toOptionalNumber(value['customPushedAtMs']);
  return {
    format: format || base.format,
    locale,
    timeZone: knownZone ? timeZoneRaw : base.timeZone,
    mode,
    customBaseMs: baseMs,
    customPushedAtMs: pushedMs,
  };
}

function clampWeatherGap(raw: unknown, fallback: number): number {
  const value = toOptionalNumber(raw);
  if (value == null) return fallback;
  return Math.min(4, Math.max(0, value));
}

function normalizeFinanceSettings(raw: unknown): CgFinanceSettings {
  const value = asRecord(raw);
  const fallback = emptyFinanceSettings();
  const known = new Set(CG_FINANCE_CYCLE.map((item) => item.id));
  const stored = value['cycleIds'];
  const cycleIds = Array.isArray(stored)
    ? CG_FINANCE_CYCLE.filter((item) =>
        stored.some((id) => asString(id) === item.id) && known.has(item.id),
      ).map((item) => item.id)
    : [...fallback.cycleIds];
  const boardStored = value['boardIds'];
  const boardIds = Array.isArray(boardStored)
    ? CG_FINANCE_BOARD.filter((item) =>
        boardStored.some((id) => asString(id) === item.id),
      ).map((item) => item.id)
    : [...(fallback.boardIds ?? CG_FINANCE_BOARD.map((item) => item.id))];
  const mode = value['mode'] === 'cycle' ? 'cycle' : 'crawl';
  const rise = value['rise'] === 'green' ? 'green' : 'red';
  return {
    mode,
    boardIds,
    cycleIds,
    secondsPerItem: clampBreakingSeconds(value['secondsPerItem']),
    speed: clampTickerSpeed(value['speed']),
    gap: clampTickerGap(value['gap']),
    fadeLeft: value['fadeLeft'] === true,
    fadeRight: value['fadeRight'] === true,
    fadeWidth: clampTickerFadeWidth(value['fadeWidth']),
    rise,
  };
}

function normalizeWeatherSettings(raw: unknown): CgWeatherSettings {
  const value = asRecord(raw);
  const loc = asRecord(value['location']);
  const lat = toOptionalNumber(loc['lat']);
  const lon = toOptionalNumber(loc['lon']);
  const name = asString(loc['name']).trim();
  const unit = value['unitMode'];
  return {
    location:
      lat != null && lon != null && name
        ? { name, lat, lon }
        : emptyWeatherSettings().location,
    unitMode: unit === 'c' || unit === 'f' ? unit : 'alternate',
    gapHum: clampWeatherGap(value['gapHum'], 0.45),
    gapIcon: clampWeatherGap(value['gapIcon'], 0.35),
  };
}

function normalizeNewsItems(raw: unknown, maxChars: number | null): CgNewsItem[] {
  if (!Array.isArray(raw)) return [];
  const used = new Set<string>();
  const items: CgNewsItem[] = [];
  raw.forEach((row, index) => {
    const value = asRecord(row);
    const text = asString(value['text']).replace(/[\r\n]+/g, '').trim();
    if (!text) return;
    if (maxChars != null && newsCharCount(text) > maxChars) return;
    let id = asString(value['id']).trim();
    if (!id || used.has(id)) id = `news-${index}`;
    if (used.has(id)) id = `news-${index}-${items.length}`;
    used.add(id);
    items.push({ id, text, enabled: value['enabled'] !== false });
  });
  return items;
}

function normalizeBreakingSettings(raw: unknown): CgBreakingSettings {
  const value = asRecord(raw);
  return { secondsPerItem: clampBreakingSeconds(value['secondsPerItem']) };
}

function normalizeTickerSettings(raw: unknown): CgTickerSettings {
  const value = asRecord(raw);
  return {
    direction: value['direction'] === 'vertical' ? 'vertical' : 'horizontal',
    speed: clampTickerSpeed(value['speed']),
    gap: clampTickerGap(value['gap']),
    fadeLeft: value['fadeLeft'] === true,
    fadeRight: value['fadeRight'] === true,
    fadeWidth: clampTickerFadeWidth(value['fadeWidth']),
  };
}

function normalizeNewsPayload(
  raw: unknown,
  kind: 'breaking' | 'ticker',
): CgLayerPayload {
  const value = asRecord(raw);
  const style = normalizeSubtitleStyle(value['style']);
  style.preset = CgSubtitlePreset.Custom;
  const transitionRaw = asRecord(value['transition']);
  const payload: CgLayerPayload = {
    ...emptyLogoPayload(),
    items: normalizeNewsItems(
      value['items'],
      kind === 'breaking' ? CG_BREAKING_MAX_CHARS : null,
    ),
    style,
    background: normalizeBackground(value['background']),
    transition: { duration_ms: normalizeDurationMs(transitionRaw['duration_ms']) },
  };
  if (kind === 'breaking') payload.breaking = normalizeBreakingSettings(value['breaking']);
  else payload.ticker = normalizeTickerSettings(value['ticker']);
  return payload;
}

function normalizeTitlePaint(
  raw: unknown,
  fallback: CgSubtitleStyle,
): CgSubtitleStyle {
  const parsed = normalizeSubtitleStyle(raw);
  return { ...fallback, ...parsed, preset: CgSubtitlePreset.Custom };
}

function normalizeTitleLive(raw: unknown): CgTitleLive {
  const value = asRecord(raw);
  const base = emptyTitleLive();
  return {
    a: asString(value['a']).trim() || base.a,
    b: asString(value['b']).trim() || base.b,
    source: asString(value['source']).trim() || base.source,
    on: value['on'] === true,
  };
}

function normalizeTitleItems(raw: unknown): CgTitleItem[] {
  if (!Array.isArray(raw)) return [];
  const used = new Set<string>();
  const items: CgTitleItem[] = [];
  raw.forEach((row, index) => {
    const value = asRecord(row);
    const source = asString(value['source']).trim();
    const variant = migrateTitleVariant(value['variant'], source);
    if (!variant) return;
    const item: CgTitleItem = {
      id: '',
      variant,
      index: asString(value['index']).trim(),
      a: asString(value['a']).trim(),
      b: asString(value['b']).trim(),
      c: asString(value['c']).trim(),
      source,
    };
    if (!item.index && !item.a && !item.b && !item.c && !item.source) return;
    let id = asString(value['id']).trim();
    if (!id || used.has(id)) id = `title-${index}`;
    if (used.has(id)) id = `title-${index}-${items.length}`;
    used.add(id);
    item.id = id;
    items.push(item);
  });
  return items;
}

function normalizeTitleSlots(
  variant: CgTitleVariant,
  raw: unknown,
  fallback: CgTitleVariantLayout,
): CgTitleVariantLayout['slots'] {
  const value = asRecord(raw);
  const slots: CgTitleVariantLayout['slots'] = {};
  for (const field of titleVariantDef(variant).fields) {
    const base = fallback.slots[field.key];
    if (!base) continue;
    slots[field.key] = clampTitleSlot(value[field.key], base);
  }
  return slots;
}

function normalizeTitleVariantLayout(
  variant: CgTitleVariant,
  raw: unknown,
  fallback: CgTitleVariantLayout,
): CgTitleVariantLayout {
  const value = asRecord(raw);
  const background = normalizeTitleBackground(
    value['background'],
    defaultTitleBackgroundLayout(variant),
  );
  return {
    slots: normalizeTitleSlots(variant, value['slots'], fallback),
    ...(background ? { background } : {}),
  };
}

function normalizeTitleBackground(
  raw: unknown,
  fallbackLayout: CgLayout,
): CgTitleVariantLayout['background'] {
  const value = asRecord(raw);
  if (Object.keys(value).length === 0) return undefined;
  const imageUrl = asString(value['imageUrl']).trim();
  if (isEmbeddedImageUrl(imageUrl)) return undefined;
  const fileName = asString(value['fileName']).trim();
  return {
    imageUrl,
    ...(fileName ? { fileName } : {}),
    layout: normalizeLayout(value['layout'] ?? fallbackLayout),
  };
}

function normalizeTitleVariants(
  raw: unknown,
): Record<CgTitleVariant, CgTitleVariantLayout> {
  const value = asRecord(raw);
  const defaults = defaultTitleVariantLayouts();
  const variants = {} as Record<CgTitleVariant, CgTitleVariantLayout>;
  for (const variant of CG_TITLE_VARIANTS) {
    const legacyKey = legacyTitleLayoutKey(variant.value);
    const stored = value[variant.value] ?? (legacyKey ? value[legacyKey] : undefined);
    variants[variant.value] = normalizeTitleVariantLayout(
      variant.value,
      stored,
      defaults[variant.value],
    );
  }
  return variants;
}

function normalizeTitleStyles(
  raw: unknown,
): Record<CgTitleStyleKey, CgSubtitleStyle> {
  const value = asRecord(raw);
  const defaults = defaultTitleStyles();
  return {
    [CgTitleStyleKey.A]: normalizeTitlePaint(value['a'], defaults[CgTitleStyleKey.A]),
    [CgTitleStyleKey.B]: normalizeTitlePaint(value['b'], defaults[CgTitleStyleKey.B]),
    [CgTitleStyleKey.C]: normalizeTitlePaint(value['c'], defaults[CgTitleStyleKey.C]),
  };
}

function normalizeTitleLiveLayout(
  raw: unknown,
  story: CgTitleVariantLayout,
): CgTitleVariantLayout {
  const value = asRecord(raw);
  if (Object.keys(value).length === 0) return cloneTitleVariantLayout(story);
  return normalizeTitleVariantLayout(
    CgTitleVariant.StoryLocator,
    value,
    defaultTitleVariantLayouts()[CgTitleVariant.StoryLocator],
  );
}

function normalizeTitleSettings(raw: unknown): CgTitleSettings {
  const value = asRecord(raw);
  const items = normalizeTitleItems(value['items']);
  const known = new Set(items.map((item) => item.id));
  const onAirRaw = value['onAir'];
  const onAir = Array.isArray(onAirRaw)
    ? onAirRaw
        .map((id) => asString(id).trim())
        .filter((id) => known.has(id))
    : [];
  const variants = normalizeTitleVariants(value['variants']);
  return {
    items,
    onAir,
    live: normalizeTitleLive(value['live']),
    liveLayout: normalizeTitleLiveLayout(
      value['liveLayout'],
      variants[CgTitleVariant.StoryLocator],
    ),
    styles: normalizeTitleStyles(value['styles']),
    variants,
  };
}

function normalizeTitlePayload(raw: unknown): CgLayerPayload {
  const value = asRecord(raw);
  const transitionRaw = asRecord(value['transition']);
  return {
    ...emptyLogoPayload(),
    title: normalizeTitleSettings(value['title']),
    transition: { duration_ms: normalizeDurationMs(transitionRaw['duration_ms']) },
  };
}

export function normalizeLayerPayload(
  type: CgElementType,
  raw: unknown,
): CgLayerPayload {
  if (type === CgElementType.Subtitle) {
    return normalizeSubtitlePayload(raw);
  }
  if (type === CgElementType.Breaking) return normalizeNewsPayload(raw, 'breaking');
  if (type === CgElementType.Ticker) return normalizeNewsPayload(raw, 'ticker');
  if (type === CgElementType.Title) return normalizeTitlePayload(raw);
  if (type === CgElementType.Finance) {
    const value = asRecord(raw);
    const style = normalizeSubtitleStyle(value['style']);
    style.preset = CgSubtitlePreset.Custom;
    const transitionRaw = asRecord(value['transition']);
    return {
      ...emptyLogoPayload(),
      style,
      finance: normalizeFinanceSettings(value['finance']),
      background: normalizeBackground(value['background']),
      transition: { duration_ms: normalizeDurationMs(transitionRaw['duration_ms']) },
    };
  }
  if (type === CgElementType.Clock || type === CgElementType.Weather) {
    const value = asRecord(raw);
    const style = normalizeSubtitleStyle(value['style']);
    style.preset = CgSubtitlePreset.Custom;
    const payload: CgLayerPayload = {
      ...emptyLogoPayload(),
      style,
      background: normalizeBackground(value['background']),
    };
    if (type === CgElementType.Clock) {
      payload.clock = normalizeClockSettings(value['clock']);
    } else {
      payload.weather = normalizeWeatherSettings(value['weather']);
    }
    return payload;
  }
  return normalizeLogoPayload(raw);
}

export function clockFormatIsKnown(format: string): boolean {
  return CG_CLOCK_FORMAT_OPTIONS.some((option) => option.value === format);
}

/** Offset string DatePipe accepts (`+0800`). Empty time zone = viewer local (no offset). */
export function timeZoneOffsetArg(timeZone: string, date: Date): string {
  if (!timeZone) return '';
  if (timeZone === 'UTC') return '+0000';
  let label = '';
  try {
    label =
      new Intl.DateTimeFormat('en-US', {
        timeZone,
        timeZoneName: 'shortOffset',
        hour: '2-digit',
      })
        .formatToParts(date)
        .find((part) => part.type === 'timeZoneName')?.value ?? '';
  } catch {
    return '+0000';
  }
  const match = /GMT([+-])(\d{1,2})(?::(\d{2}))?/.exec(label);
  if (!match) return '+0000';
  return `${match[1]}${match[2].padStart(2, '0')}${match[3] ?? '00'}`;
}

function zoneOffsetMinutes(timeZone: string, date: Date): number {
  const arg = timeZoneOffsetArg(timeZone, date);
  const match = /^([+-])(\d{2})(\d{2})$/.exec(arg);
  if (!match) return -date.getTimezoneOffset();
  const sign = match[1] === '-' ? -1 : 1;
  return sign * (Number(match[2]) * 60 + Number(match[3]));
}

/**
 * `datetime-local` value is a wall clock. Interpret it in `timeZone`
 * (empty = the Panel's zone) and return the UTC instant.
 */
export function wallClockToUtcMs(localValue: string, timeZone: string): number | null {
  const match =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/.exec(localValue);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6] ?? '0');
  if (!timeZone) {
    return new Date(year, month - 1, day, hour, minute, second).getTime();
  }
  const guess = Date.UTC(year, month - 1, day, hour, minute, second);
  const first = zoneOffsetMinutes(timeZone, new Date(guess));
  let ms = guess - first * 60_000;
  const secondOffset = zoneOffsetMinutes(timeZone, new Date(ms));
  if (secondOffset !== first) ms = guess - secondOffset * 60_000;
  return ms;
}

export function clockInstantMs(settings: CgClockSettings, nowMs: number): number {
  if (
    settings.mode === 'custom' &&
    settings.customBaseMs != null &&
    settings.customPushedAtMs != null
  ) {
    return settings.customBaseMs + (nowMs - settings.customPushedAtMs);
  }
  return nowMs;
}

/**
 * What OBS can actually see of a Layer's content: layout, look and payload
 * without the live cue (`index` / `cursor`) and `fileName`. `name` is not part
 * of it. News `items` (including ids) stay in the signature so a delete or a
 * next-pass edit still publishes. Equal signatures mean a re-publish would
 * change nothing on air.
 */
export function layerContentSignature(
  layer: Pick<CgLayerDraft, 'element_type' | 'layout' | 'look' | 'payload'>,
): string {
  const payload: Record<string, unknown> = {
    ...normalizeLayerPayload(layer.element_type, layer.payload),
  };
  delete payload['index'];
  delete payload['cursor'];
  delete payload['fileName'];
  stripTitleSignature(payload);
  const background = payload['background'];
  if (background && typeof background === 'object') {
    const copy = { ...(background as Record<string, unknown>) };
    delete copy['fileName'];
    payload['background'] = copy;
  }
  return JSON.stringify({
    layout: layer.layout,
    look: normalizeLayerLook(layer.look),
    payload,
  });
}

/** On/Off and Live `on` are not content. Live text and the queue are. */
function stripTitleSignature(payload: Record<string, unknown>): void {
  const title = payload['title'];
  if (!title || typeof title !== 'object') return;
  const copy = { ...(title as Record<string, unknown>) };
  delete copy['onAir'];
  const live = copy['live'];
  if (live && typeof live === 'object') {
    const liveCopy = { ...(live as Record<string, unknown>) };
    delete liveCopy['on'];
    copy['live'] = liveCopy;
  }
  const variants = copy['variants'];
  if (variants && typeof variants === 'object') {
    const next: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(variants as Record<string, unknown>)) {
      if (!value || typeof value !== 'object') {
        next[key] = value;
        continue;
      }
      const row = { ...(value as Record<string, unknown>) };
      const background = row['background'];
      if (background && typeof background === 'object') {
        const bg = { ...(background as Record<string, unknown>) };
        delete bg['fileName'];
        row['background'] = bg;
      }
      next[key] = row;
    }
    copy['variants'] = next;
  }
  const liveLayout = copy['liveLayout'];
  if (liveLayout && typeof liveLayout === 'object') {
    const row = { ...(liveLayout as Record<string, unknown>) };
    const background = row['background'];
    if (background && typeof background === 'object') {
      const bg = { ...(background as Record<string, unknown>) };
      delete bg['fileName'];
      row['background'] = bg;
    }
    copy['liveLayout'] = row;
  }
  payload['title'] = copy;
}

/**
 * Shared 9-grid placement for every Element (Logo, Subtitle, future ones).
 * Anchor picks a cell of the Stage; X / Y are insets from that cell's edge
 * (Top right + X=5 Y=5 → 5 from the right, 5 from the top). On a centre axis the
 * item is centred and X / Y is ignored (see `anchorIgnoresAxis`).
 *
 * `scaleAsTransform` adds `scale(layout.scale)` (Logo). Subtitle uses Scale as
 * type size instead.
 */
export function anchoredBoxCss(
  layout: CgLayout,
  options: { scaleAsTransform: boolean; defaultWidth?: number },
): Record<string, string> {
  const len = (value: number): string => logoLength(value, layout.unit);
  const x = Number.isFinite(layout.x) ? layout.x : 0;
  const y = Number.isFinite(layout.y) ? layout.y : 0;
  const scale = Number.isFinite(layout.scale) ? layout.scale : 1;
  const anchor = layout.anchor;
  const sideX = anchorSideX(anchor);
  const sideY = anchorSideY(anchor);
  const css: Record<string, string> = {
    position: 'absolute',
    transformOrigin: ANCHOR_ORIGIN[anchor],
  };

  // Always set both edges so ngStyle does not keep a stale left/right/top/bottom.
  if (sideX === 'right') {
    css['right'] = len(x);
    css['left'] = 'auto';
  } else if (sideX === 'center') {
    css['left'] = '50%';
    css['right'] = 'auto';
  } else {
    css['left'] = len(x);
    css['right'] = 'auto';
  }

  if (sideY === 'bottom') {
    css['bottom'] = len(y);
    css['top'] = 'auto';
  } else if (sideY === 'center') {
    css['top'] = '50%';
    css['bottom'] = 'auto';
  } else {
    css['top'] = len(y);
    css['bottom'] = 'auto';
  }

  const shiftX = sideX === 'center' ? '-50%' : '0';
  const shiftY = sideY === 'center' ? '-50%' : '0';
  const shift =
    shiftX === '0' && shiftY === '0'
      ? ''
      : `translate(${shiftX}, ${shiftY})`;
  const scaleCss = options.scaleAsTransform ? `scale(${scale})` : '';
  css['transform'] = [shift, scaleCss].filter(Boolean).join(' ') || 'none';

  if (layout.width != null && Number.isFinite(layout.width)) {
    css['width'] = len(layout.width);
  } else if (options.defaultWidth != null) {
    css['width'] = `${options.defaultWidth}%`;
  }
  if (layout.height != null && Number.isFinite(layout.height)) {
    css['height'] = len(layout.height);
  }
  return css;
}

/** Logo Place: shared 9-grid placement; Scale is a CSS transform. */
export function logoLayoutToCss(layout: CgLayout): Record<string, string> {
  return anchoredBoxCss(layout, { scaleAsTransform: true });
}

/**
 * Logo length. `px` is authored on the 1920×1080 Stage, which every monitor
 * renders at that size and scales as a whole, so it is used as is.
 */
export function logoLength(value: number, unit: CgLayoutUnit): string {
  return unit === CgLayoutUnit.Pixel ? `${value}px` : `${value}%`;
}

/** Subtitle Scale is type size, not a CSS transform of the caption box. */
export function subtitleLayoutToCss(
  layout: CgLayout,
  styleOrPreset: CgSubtitleStyle | CgSubtitlePreset = CgSubtitlePreset.News,
): Record<string, string> {
  const css = anchoredBoxCss(layout, { scaleAsTransform: false });
  const style: CgSubtitleStyle =
    typeof styleOrPreset === 'string'
      ? { preset: normalizeSubtitlePreset(styleOrPreset) }
      : normalizeSubtitleStyle(styleOrPreset);
  const isShow = style.preset === CgSubtitlePreset.Show;

  const baseFont =
    style.fontSize != null && style.fontSize > 0
      ? style.fontSize
      : isShow
        ? CG_SUBTITLE_SHOW_FONT_VH
        : CG_SUBTITLE_FONT_VH;
  const scale = Number.isFinite(layout.scale) ? layout.scale : 1;
  css['--cg-sub-font'] = String(baseFont * scale);

  // Anchor + X / Y give the Anchor point. Alignment says which part of the
  // shrink-to-fit caption box sits on that point horizontally: left edge,
  // centre or right edge. Vertical placement stays with Anchor. The box is not
  // clamped to the Stage, so it may overflow on purpose.
  const anchor = layout.anchor || CgAnchor.BottomCenter;
  const sideX = anchorSideX(anchor);
  const sideY = anchorSideY(anchor);
  const isTop = sideY === 'top';
  const isCenterY = sideY === 'center';
  const textAlign = resolveSubtitleAlign(style, anchor);

  const x = Number.isFinite(layout.x) ? layout.x : 0;
  const insetX = logoLength(x, layout.unit);
  const pointX =
    sideX === 'center'
      ? '50%'
      : sideX === 'right'
        ? `calc(100% - ${insetX})`
        : insetX;
  const shiftX =
    textAlign === 'left' ? '0' : textAlign === 'center' ? '-50%' : '-100%';
  const shiftY = isCenterY ? '-50%' : '0';

  css['left'] = pointX;
  css['right'] = 'auto';
  css['width'] = 'max-content';
  css['maxWidth'] = '100%';
  css['transform'] =
    shiftX === '0' && shiftY === '0'
      ? 'none'
      : `translate(${shiftX}, ${shiftY})`;

  const boxAlign = isTop ? 'flex-start' : isCenterY ? 'center' : 'flex-end';
  const originY = isTop ? 'top' : isCenterY ? 'center' : 'bottom';

  css['--cg-sub-box-align'] = boxAlign;
  css['--cg-sub-text-align'] = textAlign;
  css['--cg-sub-transform-origin'] = `${textAlign} ${originY}`;

  // The fading-out cue stays pinned to the same edge as the incoming one.
  const outShiftX = textAlign === 'center' ? '-50%' : '0';
  css['--cg-sub-outgoing-left'] =
    textAlign === 'left' ? '0' : textAlign === 'center' ? '50%' : 'auto';
  css['--cg-sub-outgoing-right'] = textAlign === 'right' ? '0' : 'auto';
  if (isTop) {
    css['--cg-sub-outgoing-top'] = '0';
    css['--cg-sub-outgoing-bottom'] = 'auto';
    css['--cg-sub-outgoing-transform'] =
      outShiftX === '0' ? 'none' : `translateX(${outShiftX})`;
  } else if (isCenterY) {
    css['--cg-sub-outgoing-top'] = '50%';
    css['--cg-sub-outgoing-bottom'] = 'auto';
    css['--cg-sub-outgoing-transform'] = `translate(${outShiftX}, -50%)`;
  } else {
    css['--cg-sub-outgoing-top'] = 'auto';
    css['--cg-sub-outgoing-bottom'] = '0';
    css['--cg-sub-outgoing-transform'] =
      outShiftX === '0' ? 'none' : `translateX(${outShiftX})`;
  }

  const color = style.color || (isShow ? '#fff6d8' : '#ffffff');
  const defaultLetterSpacing = isShow ? 0.06 : 0.104;
  Object.assign(
    css,
    textPaintToCss({
      ...style,
      color,
      scaleX: style.scaleX ?? 1,
      scaleY: style.scaleY ?? (isShow ? 1 : 1.11),
      letterSpacing:
        style.letterSpacing != null ? style.letterSpacing : defaultLetterSpacing,
      lineHeight: style.lineHeight != null ? style.lineHeight : 1.15,
      borderWidth: style.borderWidth ?? (isShow ? 0.16 : 0.12),
      borderColor: style.borderColor || '#000000',
      shadowDistance: style.shadowDistance ?? (isShow ? 2 : 0),
      shadowRadius: style.shadowRadius ?? 2,
      shadowColor: style.shadowColor || 'rgba(0, 0, 0, 0.8)',
      shadowAngle: style.shadowAngle ?? 135,
    }),
  );

  return css;
}

/**
 * Clock / Weather text box. Same Anchor point + Alignment model as Subtitle,
 * with the bug defaults (no News / Show preset).
 */
export function textBoxLayoutToCss(
  layout: CgLayout,
  style: CgSubtitleStyle,
  options?: { clamp?: boolean },
): Record<string, string> {
  const css = anchoredBoxCss(layout, { scaleAsTransform: false });
  const anchor = layout.anchor || CgAnchor.TopRight;
  const sideX = anchorSideX(anchor);
  const sideY = anchorSideY(anchor);
  const textAlign = resolveSubtitleAlign(style, anchor);
  const x = Number.isFinite(layout.x) ? layout.x : 0;
  const insetX = logoLength(x, layout.unit);
  const pointX =
    sideX === 'center'
      ? '50%'
      : sideX === 'right'
        ? `calc(100% - ${insetX})`
        : insetX;
  const shiftX =
    textAlign === 'left' ? '0' : textAlign === 'center' ? '-50%' : '-100%';
  const shiftY = sideY === 'center' ? '-50%' : '0';
  css['left'] = pointX;
  css['right'] = 'auto';
  css['width'] = 'max-content';
  css['maxWidth'] = options?.clamp === false ? 'none' : '100%';
  css['transform'] =
    shiftX === '0' && shiftY === '0'
      ? 'none'
      : `translate(${shiftX}, ${shiftY})`;
  const isTop = sideY === 'top';
  css['--cg-sub-box-align'] = isTop
    ? 'flex-start'
    : sideY === 'center'
      ? 'center'
      : 'flex-end';
  css['--cg-sub-text-align'] = textAlign;
  const originY = isTop ? 'top' : sideY === 'center' ? 'center' : 'bottom';
  css['--cg-sub-transform-origin'] = `${textAlign} ${originY}`;
  const baseFont =
    style.fontSize != null && style.fontSize > 0 ? style.fontSize : CG_BUG_FONT_VH;
  const scale = Number.isFinite(layout.scale) ? layout.scale : 1;
  css['--cg-sub-font'] = String(baseFont * scale);
  Object.assign(
    css,
    textPaintToCss({
      ...style,
      color: style.color || '#ffffff',
      scaleX: style.scaleX ?? 1,
      scaleY: style.scaleY ?? 1,
      letterSpacing: style.letterSpacing ?? 0.02,
      lineHeight: style.lineHeight ?? 1.1,
      borderWidth: style.borderWidth ?? 0.08,
      borderColor: style.borderColor || '#000000',
      shadowDistance: style.shadowDistance ?? 0,
      shadowRadius: style.shadowRadius ?? 2,
      shadowColor: style.shadowColor || '#000000',
      shadowAngle: style.shadowAngle ?? 135,
    }),
  );
  return css;
}

/** Vertical squash (0–1) so `charCount` rows fit the fixed height. Type size stays put. */
export function breakingFitScale(
  layout: CgLayout,
  style: CgSubtitleStyle,
  charCount: number,
): number {
  const chars = Math.max(1, charCount);
  const lineHeight =
    style.lineHeight != null && style.lineHeight > 0 ? style.lineHeight : 1.05;
  const height =
    layout.height != null && Number.isFinite(layout.height)
      ? layout.height
      : CG_BREAKING_HEIGHT_DEFAULT;
  const boxCqh =
    layout.unit === CgLayoutUnit.Pixel
      ? (height / CG_STAGE_REFERENCE_WIDTH_PX) * 100 * (16 / 9)
      : height;
  const scale = Number.isFinite(layout.scale) ? layout.scale : 1;
  const font =
    (style.fontSize != null && style.fontSize > 0 ? style.fontSize : CG_NEWS_FONT_VH) *
    scale;
  const scaleY = style.scaleY != null && style.scaleY > 0 ? style.scaleY : 1;
  const natural = chars * lineHeight * font * scaleY;
  if (!(natural > 0)) return 1;
  return Math.min(1, boxCqh / natural);
}

function newsPaintCss(style: CgSubtitleStyle): Record<string, string> {
  return textPaintToCss({
    ...style,
    color: style.color || '#ffffff',
    scaleX: style.scaleX ?? 1,
    scaleY: style.scaleY ?? 1,
    letterSpacing: style.letterSpacing ?? 0.02,
    lineHeight: style.lineHeight ?? 1.05,
    borderWidth: style.borderWidth ?? 0.08,
    borderColor: style.borderColor || '#000000',
    shadowDistance: style.shadowDistance ?? 0,
    shadowRadius: style.shadowRadius ?? 2,
    shadowColor: style.shadowColor || '#000000',
    shadowAngle: style.shadowAngle ?? 135,
  });
}

/** Fixed-height Breaking text box. Column width is one em at the Style size. */
export function breakingWindowCss(
  layout: CgLayout,
  style: CgSubtitleStyle,
): Record<string, string> {
  const height = layout.height ?? CG_BREAKING_HEIGHT_DEFAULT;
  const css = anchoredBoxCss({ ...layout, height }, { scaleAsTransform: false });
  css['width'] = 'max-content';
  css['overflow'] = 'hidden';
  const scale = Number.isFinite(layout.scale) ? layout.scale : 1;
  const font =
    (style.fontSize != null && style.fontSize > 0 ? style.fontSize : CG_NEWS_FONT_VH) *
    scale;
  css['--cg-brk-font'] = String(font);
  Object.assign(css, newsPaintCss(style));
  return css;
}

/**
 * Ticker text window in stage pixels from the top left.
 * An old percent + anchor layout is converted here so the picture stays put.
 */
export function tickerLayoutPixels(layout: CgLayout): CgLayout {
  const scale = Number.isFinite(layout.scale) ? layout.scale : 1;
  if (layout.unit === CgLayoutUnit.Pixel) {
    return {
      ...layout,
      x: Number.isFinite(layout.x) ? layout.x : 0,
      y: Number.isFinite(layout.y) ? layout.y : CG_TICKER_BOX_Y_DEFAULT,
      unit: CgLayoutUnit.Pixel,
      anchor: CgAnchor.TopLeft,
      scale,
      width: layout.width ?? CG_TICKER_BOX_WIDTH_DEFAULT,
      height: layout.height ?? CG_TICKER_BOX_HEIGHT_DEFAULT,
    };
  }
  const width = ((layout.width ?? CG_TICKER_WIDTH_DEFAULT) / 100) * CG_STAGE_REFERENCE_WIDTH_PX;
  const height =
    ((layout.height ?? CG_TICKER_HEIGHT_DEFAULT) / 100) * CG_STAGE_REFERENCE_HEIGHT_PX;
  const xPct = Number.isFinite(layout.x) ? layout.x : 0;
  const yPct = Number.isFinite(layout.y) ? layout.y : 0;
  const xPx = (xPct / 100) * CG_STAGE_REFERENCE_WIDTH_PX;
  const yPx = (yPct / 100) * CG_STAGE_REFERENCE_HEIGHT_PX;
  const sideX = anchorSideX(layout.anchor);
  const sideY = anchorSideY(layout.anchor);
  const left =
    sideX === 'right'
      ? CG_STAGE_REFERENCE_WIDTH_PX - width - xPx
      : sideX === 'center'
        ? (CG_STAGE_REFERENCE_WIDTH_PX - width) / 2
        : xPx;
  const top =
    sideY === 'bottom'
      ? CG_STAGE_REFERENCE_HEIGHT_PX - height - yPx
      : sideY === 'center'
        ? (CG_STAGE_REFERENCE_HEIGHT_PX - height) / 2
        : yPx;
  return {
    x: Math.round(left * 10) / 10,
    y: Math.round(top * 10) / 10,
    unit: CgLayoutUnit.Pixel,
    anchor: CgAnchor.TopLeft,
    scale,
    width: Math.round(width * 10) / 10,
    height: Math.round(height * 10) / 10,
  };
}

/** Ticker text window. Fade and gap are CSS variables on the same box. */
export function tickerWindowCss(
  layout: CgLayout,
  style: CgSubtitleStyle,
  ticker: CgTickerSettings,
): Record<string, string> {
  const box = tickerLayoutPixels(layout);
  const scale = box.scale;
  const base =
    style.fontSize != null && style.fontSize > 0 ? style.fontSize : CG_NEWS_FONT_VH;
  const upright = ticker.direction === 'vertical';
  // Up: the column is one cell wide. X is its left edge, not the centre of a full-width bar.
  const scaleX = style.scaleX != null && style.scaleX > 0 ? style.scaleX : 1;
  const columnPx =
    ((base * scale * CG_STAGE_REFERENCE_HEIGHT_PX) / 100) * scaleX * 1.5;
  const css: Record<string, string> = {
    position: 'absolute',
    left: `${box.x}px`,
    top: `${box.y}px`,
    right: 'auto',
    bottom: 'auto',
    width: upright
      ? `${columnPx}px`
      : `${box.width ?? CG_TICKER_BOX_WIDTH_DEFAULT}px`,
    height: `${box.height ?? CG_TICKER_BOX_HEIGHT_DEFAULT}px`,
    transform: 'none',
    overflow: 'hidden',
  };
  css['--cg-sub-font'] = String(base * scale);
  css['--cg-ticker-gap'] = String(ticker.gap);
  css['--cg-ticker-fade-left'] = ticker.fadeLeft ? `${ticker.fadeWidth}%` : '0%';
  css['--cg-ticker-fade-right'] = ticker.fadeRight ? `${ticker.fadeWidth}%` : '0%';
  Object.assign(css, newsPaintCss(style));
  return css;
}

/** Text alignment inside the Subtitle box; falls back to Anchor's side. */
export function resolveSubtitleAlign(
  style: CgSubtitleStyle,
  anchor: CgAnchor,
): CgSubtitleAlign {
  return style.textAlign ?? anchorSideX(anchor);
}

export function cgOutputChannelName(token: string): string {
  return `${CG_OVERLAY_CHANNEL_PREFIX}${token}`;
}

export function isOverlayTitleMessage(raw: unknown): raw is CgOverlayTitleMessage {
  const value = asRecord(raw);
  const seq = value['seq'];
  const layerId = value['layerId'];
  const onAir = value['onAir'];
  const live = asRecord(value['live']);
  return (
    value['kind'] === CG_OVERLAY_TITLE_KIND &&
    typeof layerId === 'string' &&
    layerId.length > 0 &&
    typeof seq === 'number' &&
    Number.isFinite(seq) &&
    Array.isArray(onAir) &&
    onAir.every((id) => typeof id === 'string') &&
    typeof live['a'] === 'string' &&
    typeof live['b'] === 'string' &&
    typeof live['source'] === 'string' &&
    typeof live['on'] === 'boolean'
  );
}

export function isOverlayCueMessage(raw: unknown): raw is CgOverlayCueMessage {
  const value = asRecord(raw);
  const index = value['index'];
  const cursor = value['cursor'];
  const seq = value['seq'];
  const layerId = value['layerId'];
  return (
    value['kind'] === CG_OVERLAY_CUE_KIND &&
    typeof layerId === 'string' &&
    layerId.length > 0 &&
    typeof seq === 'number' &&
    Number.isFinite(seq) &&
    typeof cursor === 'number' &&
    Number.isFinite(cursor) &&
    (index === null || (typeof index === 'number' && Number.isFinite(index)))
  );
}

/** First family name from a CSS font-family stack (for document.fonts.load). */
export function primaryFontFamily(stack: string | undefined): string {
  if (!stack) return '';
  const first = stack.split(',')[0]?.trim() ?? '';
  return first.replace(/^['"]+|['"]+$/g, '');
}

/**
 * Latin faces use the full 字距. CJK faces (including DFHei) keep English and
 * digits at 0.4× so CJK tracking does not blow the Latin runs apart.
 */
export function isLatinFontStack(stack: string | undefined): boolean {
  const name = primaryFontFamily(stack).toLowerCase();
  if (!name) return false;
  if (CG_LATIN_FONT_ALIASES.some((alias) => alias.toLowerCase() === name)) {
    return true;
  }
  return CG_SUBTITLE_FONT_OPTIONS.some(
    (font) =>
      font.latin === true &&
      primaryFontFamily(font.value).toLowerCase() === name,
  );
}

/** CSS variables for fill, stroke, shadow, and Latin tracking. Layout stays separate. */
export function textPaintToCss(paint: CgTextPaint): Record<string, string> {
  const css: Record<string, string> = {};

  if (paint.fontFamily) {
    css['--cg-sub-font-family'] = paint.fontFamily;
  }
  if (paint.fontWeight != null) {
    css['--cg-sub-font-weight'] = String(paint.fontWeight);
  }
  if (paint.italic) {
    css['--cg-sub-font-style'] = 'italic';
  }
  const decoration = textDecorationLine(paint);
  if (decoration) {
    css['--cg-sub-decoration'] = decoration;
  }
  if (paint.color) {
    css['--cg-sub-color'] = paint.color;
  }
  if (paint.gradientTo) {
    const from = paint.color || '#ffffff';
    const angle =
      paint.gradientAngle != null && Number.isFinite(paint.gradientAngle)
        ? paint.gradientAngle
        : CG_TEXT_GRADIENT_ANGLE;
    css['--cg-sub-fill-image'] =
      `linear-gradient(${angle}deg, ${from}, ${paint.gradientTo})`;
  }
  css['--cg-sub-latin-track'] = isLatinFontStack(paint.fontFamily) ? '1' : '0.4';

  if (paint.letterSpacing != null) {
    css['--cg-sub-letter-spacing'] = `${paint.letterSpacing}em`;
  }
  if (paint.lineHeight != null) {
    css['--cg-sub-line-height'] = String(paint.lineHeight);
  }
  if (paint.scaleX != null) {
    css['--cg-sub-scale-x'] = String(paint.scaleX);
  }
  if (paint.scaleY != null) {
    css['--cg-sub-scale-y'] = String(paint.scaleY);
  }
  if (paint.borderWidth != null) {
    css['--cg-sub-stroke-width'] = `${paint.borderWidth}em`;
  }
  if (paint.borderColor) {
    css['--cg-sub-stroke-color'] = paint.borderColor;
  }

  const shadowDist = paint.shadowDistance;
  const shadowCol = paint.shadowColor;
  if (
    shadowDist != null &&
    shadowDist > 0 &&
    shadowCol &&
    shadowCol !== 'transparent'
  ) {
    const shadowAngle = paint.shadowAngle ?? 135;
    const shadowRad = paint.shadowRadius ?? 0;
    const rad = (shadowAngle * Math.PI) / 180;
    const dx = Math.round(Math.cos(rad) * shadowDist * 10) / 10;
    const dy = Math.round(Math.sin(rad) * shadowDist * 10) / 10;
    css['--cg-sub-filter'] =
      `drop-shadow(${dx}px ${dy}px ${shadowRad}px ${shadowCol})`;
  } else if (shadowDist === 0) {
    css['--cg-sub-filter'] = 'none';
  }

  return css;
}

function textDecorationLine(paint: CgTextPaint): string {
  const lines: string[] = [];
  if (paint.underline) lines.push('underline');
  if (paint.strike) lines.push('line-through');
  return lines.join(' ');
}

export function buildCgOverlayUrl(token: string, location: Location): string {
  const { protocol, hostname, port } = location;
  const portPart = port && port !== '80' && port !== '443' ? `:${port}` : '';
  if (isLocalDevHost(hostname)) {
    return `${protocol}//${SUBDOMAINS.CG}.localhost${portPart}/o/${token}`;
  }
  if (hostname.endsWith('tychan.net')) {
    return `${protocol}//${SUBDOMAINS.CG}.tychan.net/o/${token}`;
  }
  if (hostname.endsWith('tszyin.com')) {
    return `${protocol}//${SUBDOMAINS.CG}.tszyin.com/o/${token}`;
  }
  return `${protocol}//${SUBDOMAINS.CG}.localhost${portPart}/o/${token}`;
}

export function isLocalDevHost(hostname: string): boolean {
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname.endsWith('.localhost')
  );
}

export function readPackageEditMode(packageId: string | null): CgPackageEditMode {
  if (!packageId || typeof localStorage === 'undefined') {
    return CG_DEFAULT_PACKAGE_EDIT_MODE;
  }
  try {
    const raw = localStorage.getItem(`${CG_EDIT_MODE_STORAGE_PREFIX}${packageId}`);
    if (raw === CgPackageEditMode.Direct || raw === CgPackageEditMode.Studio) {
      return raw;
    }
  } catch {
    /* private mode / quota */
  }
  return CG_DEFAULT_PACKAGE_EDIT_MODE;
}

export function writePackageEditMode(
  packageId: string | null,
  mode: CgPackageEditMode,
): void {
  if (!packageId || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(`${CG_EDIT_MODE_STORAGE_PREFIX}${packageId}`, mode);
  } catch {
    /* private mode / quota */
  }
}

export function isEmbeddedImageUrl(url: string): boolean {
  return url.startsWith('data:image/');
}

export function isLocalFilesystemPath(value: string): boolean {
  const trimmed = value.trim();
  return (
    /^[a-zA-Z]:[\\/]/.test(trimmed) ||
    trimmed.startsWith('\\\\') ||
    trimmed.startsWith('file:')
  );
}

export function layerSummary(layers: Pick<CgLayer, 'element_type'>[]): string {
  if (layers.length === 0) return 'No layers';
  const labels = layers.map((layer) => elementLabel(layer.element_type));
  return labels.join(' · ');
}

export function packageHasUnsavedIdentity(
  pkg: Pick<Partial<CgPackage>, 'name'>,
): boolean {
  return !pkg.name?.trim();
}

function parseElementType(raw: unknown): CgElementType | null {
  return Object.values(CgElementType).includes(raw as CgElementType)
    ? (raw as CgElementType)
    : null;
}

function asRecord(raw: unknown): Record<string, unknown> {
  if (typeof raw === 'object' && raw !== null) {
    return raw as Record<string, unknown>;
  }
  return {};
}

export function setCgDesktopViewport(doc: Document, lock: boolean): void {
  const metas = doc.getElementsByTagName('meta');
  for (let i = 0; i < metas.length; i++) {
    const meta = metas.item(i);
    if (meta?.getAttribute('name') === 'viewport') {
      meta.setAttribute(
        'content',
        lock ? CG_DESKTOP_VIEWPORT : CG_PAGE_VIEWPORT,
      );
      return;
    }
  }
}

/** Jaxfr CG admin (`/cg`, `/cg/list`, Panel, Layer desk). Not overlay `/cg-live`. */
export function isCgAdminPath(path: string): boolean {
  return path === '/cg' || path.startsWith('/cg/');
}

/** Panel / Layer desk only — list keeps the normal AppToolbar. */
export function isCgPanelPath(path: string): boolean {
  return (
    path === '/cg/new' ||
    path.startsWith('/cg/new/') ||
    path.startsWith('/cg/edit/')
  );
}

export function isSameCgPackageUrl(fromUrl: string, toUrl: string): boolean {
  const path = (url: string) => url.split('?')[0].replace(/\/+$/, '') || '/';
  const from = path(fromUrl);
  const to = path(toUrl);
  if (from.startsWith('/cg/new') && to.startsWith('/cg/new')) return true;
  const fromId = from.match(/^\/cg\/edit\/([^/]+)/)?.[1];
  const toId = to.match(/^\/cg\/edit\/([^/]+)/)?.[1];
  return !!fromId && fromId === toId;
}

function asString(raw: unknown): string {
  return typeof raw === 'string' ? raw : '';
}

function toFiniteNumber(raw: unknown, fallback: number): number {
  const value = typeof raw === 'number' ? raw : Number(raw);
  return Number.isFinite(value) ? value : fallback;
}

function toOptionalNumber(raw: unknown): number | null {
  if (raw == null || raw === '') return null;
  const value = typeof raw === 'number' ? raw : Number(raw);
  return Number.isFinite(value) ? value : null;
}

function asTextWeight(raw: unknown): CgTextWeight | null {
  const value = toOptionalNumber(raw);
  if (
    value === CG_TEXT_WEIGHT_REGULAR ||
    value === CG_TEXT_WEIGHT_MEDIUM ||
    value === CG_TEXT_WEIGHT_BOLD
  ) {
    return value;
  }
  return null;
}

function isAnchor(raw: unknown): raw is CgAnchor {
  return Object.values(CgAnchor).includes(raw as CgAnchor);
}
