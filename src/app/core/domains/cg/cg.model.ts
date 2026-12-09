import { RecordStatus } from '../../models/status.enum';
import {
  CgAnchor,
  CgElementType,
  CgLayerLook,
  CgLayoutUnit,
  CgOutputKind,
  CgPackageLook,
  CgPackageRole,
  CgSubtitlePreset,
  CgTextWeight,
  CgTitleField,
  CgTitleStyleKey,
  CgTitleVariant,
} from './cg.constants';

export interface CgLayout {
  x: number;
  y: number;
  unit: CgLayoutUnit;
  anchor: CgAnchor;
  scale: number;
  width?: number | null;
  height?: number | null;
}

export interface CgLogoPayload {
  imageUrl: string;
  fileName?: string;
}

/** Text alignment inside the Subtitle box; independent of Anchor. */
export type CgSubtitleAlign = 'left' | 'center' | 'right';

/**
 * Shared text paint for Subtitle and later text Elements.
 * Every field is optional so a missing value keeps the previous look.
 */
export interface CgTextPaint {
  fontFamily?: string;
  fontSize?: number;
  /** `700` = bold. Absent = preset default (News 400, Show 500). */
  fontWeight?: CgTextWeight;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  color?: string;
  /** Second stop. Present = linear gradient from `color`; absent = solid fill. */
  gradientTo?: string;
  /** CSS `linear-gradient` angle. `90` = left to right. */
  gradientAngle?: number;
  letterSpacing?: number;
  lineHeight?: number;
  scaleX?: number;
  scaleY?: number;
  borderWidth?: number;
  borderColor?: string;
  shadowAngle?: number;
  shadowDistance?: number;
  shadowRadius?: number;
  shadowColor?: string;
}

export interface CgSubtitleStyle extends CgTextPaint {
  preset: CgSubtitlePreset;
  textAlign?: CgSubtitleAlign;
}

/** Optional image behind Clock / Weather text. Place is independent of the text box. */
export interface CgBackground {
  imageUrl: string;
  fileName?: string;
  layout: CgLayout;
}

export type CgClockLocale = 'en' | 'zh-Hant';
export type CgClockMode = 'live' | 'custom';

export interface CgClockSettings {
  /** Angular `DatePipe` name or pattern. */
  format: string;
  locale: CgClockLocale;
  /** IANA zone. Empty = the viewer's local zone. */
  timeZone: string;
  mode: CgClockMode;
  /** UTC instant of the wall-clock time the operator pushed. */
  customBaseMs: number | null;
  /** `Date.now()` on the Panel when Push was clicked. */
  customPushedAtMs: number | null;
}

export interface CgWeatherLocation {
  name: string;
  lat: number;
  lon: number;
}

export type CgWeatherUnitMode = 'alternate' | 'c' | 'f';

export interface CgWeatherSettings {
  location: CgWeatherLocation | null;
  unitMode: CgWeatherUnitMode;
  /** Space between temperature and humidity, in em. */
  gapHum: number;
  /** Space between humidity and the condition icon, in em. */
  gapIcon: number;
}

/** Which colour means a rise. Hong Kong news uses red. */
export type CgFinanceRise = 'red' | 'green';

export type CgFinanceMode = 'crawl' | 'cycle';

/**
 * Finance look. Symbols stay in the catalog. Crawl speed / gap / fade use the
 * same units as Ticker; one-by-one seconds use the same range as Breaking.
 */
export interface CgFinanceSettings {
  mode: CgFinanceMode;
  /**
   * Crawl stock ids, in catalog order. Absent on an old row means the whole board.
   * An empty array means the operator turned every name off.
   */
  boardIds?: string[];
  /** Enabled cycle ids, in catalog order. Crawl ignores this. */
  cycleIds: string[];
  secondsPerItem: number;
  speed: number;
  gap: number;
  fadeLeft: boolean;
  fadeRight: boolean;
  fadeWidth: number;
  rise: CgFinanceRise;
}

/** One news line. `id` stays put for "Apply now"; "Next pass" mints a new id. */
export interface CgNewsItem {
  id: string;
  text: string;
  enabled: boolean;
}

export type CgNewsInsertAt = 'top' | 'after' | 'bottom';

export interface CgBreakingSettings {
  /** How long each enabled line stays up, then the next one. */
  secondsPerItem: number;
}

/** `horizontal` scrolls right to left. `vertical` is one upright column scrolling up. */
export type CgTickerDirection = 'horizontal' | 'vertical';

export interface CgTickerSettings {
  direction: CgTickerDirection;
  /**
   * Percent of the stage span per second.
   * Horizontal uses stage width. Vertical uses stage height.
   */
  speed: number;
  /** Space between items, in em, along the scroll. */
  gap: number;
  /**
   * Exit edge and entry edge. Horizontal: left / right.
   * Vertical: top / bottom (same two fields, labels change on the desk).
   */
  fadeLeft: boolean;
  fadeRight: boolean;
  /** Fade length as a percent of the text window. */
  fadeWidth: number;
}

/** Inner cue / future Layer animation. Not Package Appear. */
export interface CgLayerTransition {
  duration_ms: number;
}

/** Where the word sits inside its own box. */
export type CgTitleAlign = 'left' | 'center' | 'right';

/**
 * One text box on the Stage. Anchor is the 9-grid cell; X / Y are design pixels
 * inset from that cell (1920-wide canvas, same unit as Logo px). Width is the
 * box in those pixels. Align places the word inside the box.
 * Text longer than Width squashes inside that box only.
 */
export interface CgTitleSlot {
  anchor: CgAnchor;
  x: number;
  y: number;
  width: number;
  align: CgTitleAlign;
}

export type CgTitleSlots = Partial<Record<CgTitleField, CgTitleSlot>>;

/** One saved Title. Empty strings are kept so an edit can clear a field. */
export interface CgTitleItem {
  id: string;
  variant: CgTitleVariant;
  index: string;
  a: string;
  b: string;
  c: string;
  source: string;
}

/** Live breaking bar. Text stays put until that field is Pushed. */
export interface CgTitleLive {
  a: string;
  b: string;
  source: string;
  on: boolean;
}

/** Per-template background and each word's own box. Background and words are placed separately. */
export interface CgTitleVariantLayout {
  background?: CgBackground;
  slots: CgTitleSlots;
}

export interface CgTitleSettings {
  items: CgTitleItem[];
  /** Item ids on screen. Same template may overlap; the operator manages that. */
  onAir: string[];
  live: CgTitleLive;
  /**
   * Item style for the Live bar. Same boxes as Story + locator.
   * Old rows omit this; readers copy that layer's Story + locator once.
   * Not a queue template, and not `variants.live` (that legacy key is Locator).
   */
  liveLayout: CgTitleVariantLayout;
  styles: Record<CgTitleStyleKey, CgSubtitleStyle>;
  variants: Record<CgTitleVariant, CgTitleVariantLayout>;
}

export type CgTitleFieldMap = Record<CgTitleField, string>;

export interface CgSubtitlePayload {
  lines: string[];
  /** On-air cue. `null` = blank air. */
  index: number | null;
  /** Last clicked / last on-air row. Kept when Blank. */
  cursor: number;
  style: CgSubtitleStyle;
  transition: CgLayerTransition;
}

export type CgLayerPayload = CgLogoPayload &
  CgSubtitlePayload & {
    background?: CgBackground;
    clock?: CgClockSettings;
    weather?: CgWeatherSettings;
    /** Stock crawl or index / rate card. Quotes are not stored here. */
    finance?: CgFinanceSettings;
    /** Breaking and Ticker queue. Stable ids drive on-air retention. */
    items?: CgNewsItem[];
    breaking?: CgBreakingSettings;
    ticker?: CgTickerSettings;
    /**
     * Title queue, styles, and per-variant place. Nested so it does not
     * collide with the Breaking / Ticker `items` array.
     */
    title?: CgTitleSettings;
  };

export interface CgPackage {
  tb_tyapp_cgpk_id: string;
  tb_tyapp_cgpk_seq_no?: number;
  /** Signed-in owner. Layers follow this package; they have no owner of their own. */
  user_id: string;
  name: string;
  role: CgPackageRole;
  public_token: string;
  /** `0` = cut. Default fade is `CG_DEFAULT_DURATION_MS`. */
  duration_ms: number;
  look: CgPackageLook;
  status: RecordStatus;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface CgLayer {
  tb_tyapp_cgly_id: string;
  tb_tyapp_cgly_seq_no?: number;
  package_id: string;
  element_type: CgElementType;
  public_token: string;
  name: string;
  layout: CgLayout;
  payload: CgLayerPayload;
  visible: boolean;
  look: CgLayerLook;
  sort_order: number;
  status: RecordStatus;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface CgLayerDraft {
  clientId: string;
  tb_tyapp_cgly_id?: string;
  element_type: CgElementType;
  public_token: string;
  name: string;
  layout: CgLayout;
  payload: CgLayerPayload;
  visible: boolean;
  look: CgLayerLook;
  sort_order: number;
  status: RecordStatus;
}

export interface CgPublicOutput {
  kind: CgOutputKind;
  packageName: string;
  packageRole: CgPackageRole;
  durationMs: number;
  look: CgPackageLook;
  layers: CgLayer[];
  /** Content signature from the DB (excludes the live cue). */
  rev?: string;
}

/** One Layer's live cue as stored in the DB (safety-poll drift check only). */
export interface CgOutputStateCue {
  id: string;
  index: number | null;
  cursor: number;
}

/** Title air as stored in the DB (safety-poll drift check only). */
export interface CgOutputStateTitle {
  id: string;
  onAir: string[];
  liveOn: boolean;
}

/** Tiny safety-poll response: content `rev` + stored cues and Title air. */
export interface CgOutputState {
  rev: string;
  cues: CgOutputStateCue[];
  /** Empty until `cg-title.sql` is applied, or when no Title Layer is on the output. */
  titles: CgOutputStateTitle[];
}

/** Live cue on the overlay broadcast — not a full output snapshot. */
export interface CgOverlayCueMessage {
  kind: 'cue';
  layerId: string;
  index: number | null;
  cursor: number;
  seq: number;
}

/** Title On/Off or Live Push. Not a full output snapshot. */
export interface CgOverlayTitleMessage {
  kind: 'title';
  layerId: string;
  onAir: string[];
  live: CgTitleLive;
  seq: number;
}
