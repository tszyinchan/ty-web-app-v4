export interface TimeZoneOption {
  id: string;
  label: string;
}

export type ClockFace = 'digital' | 'analog' | 'flip';
export type ClockPalette = 'teal' | 'solar' | 'mono';
export type ColorMode = 'light' | 'dark';
export type SolarPhase = 'dawn' | 'day' | 'dusk' | 'night';

export interface HourNumber {
  hour: number;
  x: number;
  y: number;
  major: boolean;
}

export interface ClockParts {
  hour24: number;
  minute: number;
  second: number;
  millisecond: number;
  hourPair: string;
  minutePair: string;
  secondPair: string;
  period: 'AM' | 'PM' | '';
  weekdayShort: string;
  dayOfMonth: string;
  dateIso: string;
  utcOffset: string;
  tzShort: string;
  hourDeg: number;
  minuteDeg: number;
  secondDeg: number;
  secondProgress: number;
  minuteProgress: number;
  dotX: number;
  dotY: number;
  solarPhase: SolarPhase;
}

export interface WorldClockItem {
  id: string;
  label: string;
  time: string;
  period: string;
  dayDelta: number;
  active: boolean;
}

export interface FlipDigitState {
  current: string;
  previous: string;
  seq: number;
}

export const ANALOG_MINUTE_MARKS = Array.from({ length: 60 }, (_, i) => i);

export const ANALOG_HOUR_NUMBERS: HourNumber[] = Array.from(
  { length: 12 },
  (_, i) => {
    const hour = i === 0 ? 12 : i;
    const angle = (i * 30 - 90) * (Math.PI / 180);
    return {
      hour,
      x: 180 + 108 * Math.cos(angle),
      y: 180 + 108 * Math.sin(angle),
      major: hour % 3 === 0,
    };
  },
);

/** Friendly shortcuts shown first in the timezone dropdown and world strip. */
export const PINNED_TIME_ZONES: TimeZoneOption[] = [
  { id: 'America/Toronto', label: 'Toronto' },
  { id: 'Asia/Hong_Kong', label: 'Hong Kong' },
  { id: 'Asia/Tokyo', label: 'Japan' },
];

const STORAGE_KEYS = {
  timeZone: 'time.timezone',
  face: 'time.face',
  palette: 'time.palette',
  colorMode: 'time.colorMode',
  use24Hour: 'time.use24Hour',
  showSeconds: 'time.showSeconds',
  sweep: 'time.sweep',
} as const;

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private mode / quota; selection still applies for this visit.
  }
}

export function formatTimeZoneLabel(id: string): string {
  return id.replace(/_/g, ' ').replace(/\//g, ' / ');
}

export function listTimeZones(): TimeZoneOption[] {
  let ids: string[];
  try {
    ids = Intl.supportedValuesOf('timeZone');
  } catch {
    ids = PINNED_TIME_ZONES.map((zone) => zone.id);
  }
  return ids.map((id) => ({ id, label: formatTimeZoneLabel(id) }));
}

export function persistTimeZone(id: string): void {
  writeStorage(STORAGE_KEYS.timeZone, id);
}

export function resolveInitialTimeZone(allIds: string[]): string {
  const stored = readStorage(STORAGE_KEYS.timeZone);
  if (stored && allIds.includes(stored)) return stored;

  try {
    const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (local && allIds.includes(local)) return local;
  } catch {
    // ignore
  }

  return PINNED_TIME_ZONES[0].id;
}

export function persistClockFace(face: ClockFace): void {
  writeStorage(STORAGE_KEYS.face, face);
}

export function resolveInitialClockFace(): ClockFace {
  const stored = readStorage(STORAGE_KEYS.face);
  if (stored === 'digital' || stored === 'analog' || stored === 'flip') {
    return stored;
  }
  return 'digital';
}

export function persistPalette(palette: ClockPalette): void {
  writeStorage(STORAGE_KEYS.palette, palette);
}

export function resolveInitialPalette(): ClockPalette {
  const stored = readStorage(STORAGE_KEYS.palette);
  if (stored === 'teal' || stored === 'solar' || stored === 'mono') {
    return stored;
  }
  return 'teal';
}

export function persistColorMode(mode: ColorMode): void {
  writeStorage(STORAGE_KEYS.colorMode, mode);
}

export function resolveStoredColorMode(): ColorMode | null {
  const stored = readStorage(STORAGE_KEYS.colorMode);
  if (stored === 'light' || stored === 'dark') return stored;
  return null;
}

export function persistUse24Hour(value: boolean): void {
  writeStorage(STORAGE_KEYS.use24Hour, String(value));
}

export function resolveUse24Hour(): boolean {
  const stored = readStorage(STORAGE_KEYS.use24Hour);
  return stored === null ? true : stored === 'true';
}

export function persistShowSeconds(value: boolean): void {
  writeStorage(STORAGE_KEYS.showSeconds, String(value));
}

export function resolveShowSeconds(): boolean {
  const stored = readStorage(STORAGE_KEYS.showSeconds);
  return stored === null ? true : stored === 'true';
}

export function persistSweep(value: boolean): void {
  writeStorage(STORAGE_KEYS.sweep, String(value));
}

export function resolveSweep(): boolean {
  const stored = readStorage(STORAGE_KEYS.sweep);
  return stored === null ? true : stored === 'true';
}

export function resolveSolarPhase(hour24: number): SolarPhase {
  if (hour24 >= 5 && hour24 < 8) return 'dawn';
  if (hour24 >= 8 && hour24 < 17) return 'day';
  if (hour24 >= 17 && hour24 < 20) return 'dusk';
  return 'night';
}

function extractParts(
  date: Date,
  timeZone: string,
  timeZoneName?: 'short' | 'shortOffset',
): Partial<Record<Intl.DateTimeFormatPartTypes, string>> {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
    ...(timeZoneName ? { timeZoneName } : {}),
  });

  const map: Partial<Record<Intl.DateTimeFormatPartTypes, string>> = {};
  for (const part of formatter.formatToParts(date)) {
    map[part.type] = part.value;
  }
  return map;
}

function toDayIndex(year: string, month: string, day: string): number {
  return Math.floor(
    Date.UTC(Number(year) || 0, (Number(month) || 1) - 1, Number(day) || 1) /
      86_400_000,
  );
}

function formatOffsetLabel(raw: string): string {
  if (!raw || raw === 'GMT' || raw === 'UTC') return 'UTC+0';
  return raw.replace('GMT', 'UTC');
}

export function formatClock(
  date: Date,
  timeZone: string,
  use24Hour: boolean,
  sweep: boolean,
  showSeconds: boolean,
): ClockParts {
  const parts = extractParts(date, timeZone, 'shortOffset');
  const shortParts = extractParts(date, timeZone, 'short');

  const hour24 = Number(parts.hour) || 0;
  const minute = Number(parts.minute) || 0;
  const second = Number(parts.second) || 0;
  const ms = date.getMilliseconds();

  const secValue = sweep ? second + ms / 1000 : second;
  const minuteProgress = minute + secValue / 60;
  const ringProgress = showSeconds ? secValue : minuteProgress;
  const ringAngle = (ringProgress * 6 - 90) * (Math.PI / 180);

  const displayHour = use24Hour ? hour24 : hour24 % 12 || 12;
  const period: 'AM' | 'PM' | '' = use24Hour
    ? ''
    : hour24 >= 12
      ? 'PM'
      : 'AM';

  const year = parts.year ?? '';
  const month = parts.month ?? '';
  const day = parts.day ?? '';
  const tzShortRaw = shortParts.timeZoneName ?? '';
  const tzShort = tzShortRaw.startsWith('GMT') ? '' : tzShortRaw;

  return {
    hour24,
    minute,
    second,
    millisecond: ms,
    hourPair: String(displayHour).padStart(2, '0'),
    minutePair: String(minute).padStart(2, '0'),
    secondPair: String(second).padStart(2, '0'),
    period,
    weekdayShort: (parts.weekday ?? '').toUpperCase(),
    dayOfMonth: String(Number(day) || 0),
    dateIso: `${year}-${month}-${day}`,
    utcOffset: formatOffsetLabel(parts.timeZoneName ?? ''),
    tzShort,
    hourDeg: (hour24 % 12) * 30 + minute * 0.5 + secValue * (0.5 / 60),
    minuteDeg: minute * 6 + secValue * 0.1,
    secondDeg: secValue * 6,
    secondProgress: secValue,
    minuteProgress,
    dotX: 180 + 158 * Math.cos(ringAngle),
    dotY: 180 + 158 * Math.sin(ringAngle),
    solarPhase: resolveSolarPhase(hour24),
  };
}

export function formatWorldClocks(
  date: Date,
  activeZone: string,
  use24Hour: boolean,
): WorldClockItem[] {
  const refParts = extractParts(date, activeZone);
  const refDay = toDayIndex(
    refParts.year ?? '',
    refParts.month ?? '',
    refParts.day ?? '',
  );

  return PINNED_TIME_ZONES.map((zone) => {
    const p = extractParts(date, zone.id);
    const hour24 = Number(p.hour) || 0;
    const displayHour = use24Hour ? hour24 : hour24 % 12 || 12;
    const dayIndex = toDayIndex(p.year ?? '', p.month ?? '', p.day ?? '');
    return {
      id: zone.id,
      label: zone.label,
      time: `${String(displayHour).padStart(2, '0')}:${p.minute ?? '00'}`,
      period: use24Hour ? '' : hour24 >= 12 ? 'PM' : 'AM',
      dayDelta: dayIndex - refDay,
      active: zone.id === activeZone,
    };
  });
}

export function advanceFlipState(
  prev: FlipDigitState,
  nextValue: string,
): FlipDigitState {
  if (prev.current === nextValue) return prev;
  return {
    previous: prev.current,
    current: nextValue,
    seq: prev.seq + 1,
  };
}
