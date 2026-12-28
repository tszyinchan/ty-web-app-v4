/** Date helpers that work on plain `YYYY-MM-DD` strings plus an IANA time zone. */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

export const FALLBACK_TIME_ZONE = 'America/Toronto';

export function safeTimeZone(value: unknown): string {
  if (typeof value !== 'string' || !value) return FALLBACK_TIME_ZONE;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return value;
  } catch {
    return FALLBACK_TIME_ZONE;
  }
}

export function isDateString(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function zonedParts(date: Date, timeZone: string): Record<string, number> {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(date);
  const out: Record<string, number> = {};
  for (const p of parts) {
    if (p.type !== 'literal') out[p.type] = Number(p.value);
  }
  return out;
}

/** Today's calendar date in the given zone. */
export function todayIn(timeZone: string): string {
  const p = zonedParts(new Date(), timeZone);
  return `${p['year']}-${pad(p['month'])}-${pad(p['day'])}`;
}

export function weekdayOf(dateStr: string): string {
  return new Date(`${dateStr}T00:00:00Z`).toLocaleDateString('en-US', {
    weekday: 'long',
    timeZone: 'UTC',
  });
}

export function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  return new Date(d.getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  const a = new Date(`${from}T00:00:00Z`).getTime();
  const b = new Date(`${to}T00:00:00Z`).getTime();
  return Math.round((b - a) / DAY_MS);
}

/** UTC instant (ISO) of local midnight at the start of `dateStr` in `timeZone`. */
export function localDayStartIso(dateStr: string, timeZone: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const guess = Date.UTC(y, m - 1, d);
  const p = zonedParts(new Date(guess), timeZone);
  const asUtc = Date.UTC(
    p['year'],
    p['month'] - 1,
    p['day'],
    p['hour'],
    p['minute'],
    p['second'],
  );
  const offset = asUtc - guess;
  return new Date(guess - offset).toISOString();
}

/** Local calendar date (YYYY-MM-DD) of an ISO instant. */
export function localDateOf(iso: string, timeZone: string): string {
  const p = zonedParts(new Date(iso), timeZone);
  return `${p['year']}-${pad(p['month'])}-${pad(p['day'])}`;
}

/** Local time of day of an ISO instant, as decimal hours (9:30 → 9.5). */
export function localHourOf(iso: string, timeZone: string): number | null {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const p = zonedParts(d, timeZone);
  return p['hour'] + p['minute'] / 60;
}

export function formatHour(decimal: number | null): string | null {
  if (decimal === null || !Number.isFinite(decimal)) return null;
  const total = Math.round(decimal * 60);
  return `${pad(Math.floor(total / 60) % 24)}:${pad(total % 60)}`;
}

/** Monday of the week that contains `dateStr`. */
export function weekStartOf(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7;
  return addDays(dateStr, -dow);
}

export function pad(n: number): string {
  return String(n).padStart(2, '0');
}
