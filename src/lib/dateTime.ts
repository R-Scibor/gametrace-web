import i18n from '../i18n';
import { intlLocale } from '../i18n/resolve';

/** Wall-clock parts of a `YYYY-MM-DDTHH:mm` value. `month` is 0-based like `Date`. */
export interface LocalParts {
  year: number;
  month: number;
  day: number;
  hours: number;
  minutes: number;
}

const LOCAL_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/;

const pad2 = (n: number) => String(n).padStart(2, '0');

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

/** Parses the same `YYYY-MM-DDTHH:mm` string a native datetime-local input uses. */
export function parseLocalValue(value: string): LocalParts | null {
  const m = LOCAL_RE.exec(value);
  if (!m) return null;
  const parts = {
    year: Number(m[1]),
    month: Number(m[2]) - 1,
    day: Number(m[3]),
    hours: Number(m[4]),
    minutes: Number(m[5]),
  };
  if (parts.month < 0 || parts.month > 11) return null;
  if (parts.day < 1 || parts.day > daysInMonth(parts.year, parts.month)) return null;
  if (parts.hours > 23 || parts.minutes > 59) return null;
  return parts;
}

export function toLocalValue(p: LocalParts): string {
  return `${p.year}-${pad2(p.month + 1)}-${pad2(p.day)}T${pad2(p.hours)}:${pad2(p.minutes)}`;
}

export function partsFromDate(d: Date): LocalParts {
  return {
    year: d.getFullYear(),
    month: d.getMonth(),
    day: d.getDate(),
    hours: d.getHours(),
    minutes: d.getMinutes(),
  };
}

/** `YYYY-MM-DD` key for one calendar day. */
export function dayKey(year: number, month: number, day: number): string {
  return `${year}-${pad2(month + 1)}-${pad2(day)}`;
}

/**
 * Monday-first weeks for one month. Each row has 7 cells, `null` outside the
 * month. Same shape as the mobile sheet's grid.
 */
export function buildMonthMatrix(year: number, month: number): (number | null)[][] {
  const lead = (new Date(year, month, 1).getDay() + 6) % 7;
  const total = daysInMonth(year, month);
  const cells: (number | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= total; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);
  const rows: (number | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
  return rows;
}

/** Moves a day by `delta` days, crossing month and year edges. */
export function shiftDay(year: number, month: number, day: number, delta: number) {
  const d = new Date(year, month, day + delta);
  return { year: d.getFullYear(), month: d.getMonth(), day: d.getDate() };
}

/**
 * The field label in the app language. Same numeric layout as `formatDate`
 * (e.g. "17.11.2026, 20:54"), so a date reads the same in the picker, in the
 * overlap notice and everywhere else outside the compact lists.
 */
export function formatLocalValue(value: string): string | null {
  const p = parseLocalValue(value);
  if (!p) return null;
  // The value is a wall clock, not an instant: format it as UTC so the browser
  // timezone (and its DST gaps) cannot move it.
  return new Date(Date.UTC(p.year, p.month, p.day, p.hours, p.minutes)).toLocaleString(
    intlLocale(i18n.language),
    {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'UTC',
    },
  );
}

/** The IANA zone of this browser, or UTC when it cannot be read. */
export function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

function isValidZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** The profile zone when it is a valid IANA name, otherwise the browser zone. */
export function resolveTimeZone(timeZone: string | null | undefined): string {
  return timeZone && isValidZone(timeZone) ? timeZone : browserTimeZone();
}

const zoneFormatters = new Map<string, Intl.DateTimeFormat>();

function zoneParts(ms: number, timeZone: string): LocalParts {
  let fmt = zoneFormatters.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
    zoneFormatters.set(timeZone, fmt);
  }
  const get = (type: string) => Number(fmt.formatToParts(ms).find((x) => x.type === type)?.value);
  return {
    year: get('year'),
    month: get('month') - 1,
    day: get('day'),
    hours: get('hour') % 24,
    minutes: get('minute'),
  };
}

/** The wall clock `YYYY-MM-DDTHH:mm` an instant shows in `timeZone`. Empty for an empty input. */
export function isoToZonedValue(iso: string, timeZone: string): string {
  if (!iso) return '';
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) return '';
  return toLocalValue(zoneParts(ms, timeZone));
}

const MINUTE = 60_000;
const sameWallClock = (a: LocalParts, b: LocalParts) =>
  a.year === b.year && a.month === b.month && a.day === b.day && a.hours === b.hours && a.minutes === b.minutes;

/**
 * The instant for a `YYYY-MM-DDTHH:mm` wall clock read in `timeZone`. Null when the value does
 * not parse.
 *
 * - Normal time: the one instant that shows this wall clock.
 * - Repeated hour (clocks go back): two instants show it. `preferredIso`, the stored instant
 *   when editing, wins if it shows the same wall clock. Otherwise the earlier one is used.
 * - Skipped hour (clocks go forward): no instant shows it. It resolves to the instant the
 *   clocks jump to, just after the gap, in every zone.
 */
export function zonedValueToDate(
  value: string,
  timeZone: string,
  preferredIso?: string | null,
): Date | null {
  const p = parseLocalValue(value);
  if (!p) return null;
  const asUtc = Date.UTC(p.year, p.month, p.day, p.hours, p.minutes);
  const offsetAt = (ms: number) => {
    const z = zoneParts(ms, timeZone);
    // zoneParts has no seconds, so compare against the start of the minute.
    return Date.UTC(z.year, z.month, z.day, z.hours, z.minutes) - Math.floor(ms / MINUTE) * MINUTE;
  };
  // Offsets in force within a day on either side, so a transition next to the value is seen.
  const offsets = new Set<number>();
  for (let h = -24; h <= 24; h += 6) offsets.add(offsetAt(asUtc + h * 60 * MINUTE));
  const candidates = [...offsets].map((o) => asUtc - o).sort((a, b) => a - b);
  const valid = candidates.filter((ms) => sameWallClock(zoneParts(ms, timeZone), p));

  if (valid.length > 0) {
    if (preferredIso) {
      const preferred = new Date(preferredIso).getTime();
      if (!Number.isNaN(preferred)) {
        // Compare at minute precision: the field has no seconds.
        const match = valid.find((ms) => Math.floor(preferred / MINUTE) === Math.floor(ms / MINUTE));
        if (match !== undefined) return new Date(preferred);
      }
    }
    return new Date(valid[0]);
  }

  // Skipped hour: find where the offset changes between the earliest and latest candidate.
  let lo = candidates[0];
  let hi = candidates[candidates.length - 1];
  const before = offsetAt(lo);
  while (hi - lo > 1000) {
    const mid = lo + Math.floor((hi - lo) / 2);
    if (offsetAt(mid) === before) lo = mid;
    else hi = mid;
  }
  return new Date(Math.ceil(hi / 1000) * 1000);
}

/** Full spoken date for a day button, e.g. "17 listopada 2026". */
export function formatDayLabel(year: number, month: number, day: number): string {
  return new Date(year, month, day).toLocaleDateString(intlLocale(i18n.language), {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}
