import i18n from '../i18n';
import { intlLocale } from '../i18n/resolve';

export interface FormatOptions {
  timeZone?: string;
}

/**
 * Resolved per call rather than captured at module load, so a language switch
 * applies to dates already on screen without reloading.
 */
const locale = () => intlLocale(i18n.language);

export const EMPTY_VALUE = '-';

/**
 * Whole minutes of a duration, rounded to the NEAREST minute (30 s and above rounds up), so
 * a session from 13:54 to 14:27 (33 min) is not shown as 32m. Shared by every duration
 * formatter so the ranking rows and the totals round the same way.
 */
function nearestMinutes(seconds: number): number {
  return Math.round(seconds / 60);
}

export function formatDuration(seconds: number | null | undefined): string {
  if (!seconds) return EMPTY_VALUE;
  const total = nearestMinutes(seconds);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export interface DurationPart {
  value: number;
  unit: 'h' | 'm';
}

/** Hours and minutes as separate parts, so big figures can render the units smaller. */
export function durationParts(seconds: number | null | undefined): DurationPart[] | null {
  if (seconds == null || Number.isNaN(seconds)) return null;
  const total = nearestMinutes(Math.max(0, seconds));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h > 0
    ? [
        { value: h, unit: 'h' },
        { value: m, unit: 'm' },
      ]
    : [{ value: m, unit: 'm' }];
}

export function formatDurationOrZero(seconds: number | null | undefined): string {
  const parts = durationParts(seconds);
  if (!parts) return EMPTY_VALUE;
  return parts.map((p) => `${p.value}${p.unit}`).join(' ');
}

/** Chart axis tick for values already in hours, e.g. the analytics trend Y axis. */
export function formatHourTick(value: number | string): string {
  return `${value}h`;
}

export function formatHours(seconds: number): string {
  return (seconds / 3600).toFixed(1);
}

export function formatDate(iso: string, options?: FormatOptions): string {
  return new Date(iso).toLocaleString(locale(), {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: options?.timeZone,
  });
}

/** Date without time — for purge dates, where the exact minute is misleading
 *  (the purge sweep runs nightly, so deletion lands on or shortly after). */
export function formatDateOnly(iso: string, options?: FormatOptions): string {
  return new Date(iso).toLocaleDateString(locale(), {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    timeZone: options?.timeZone,
  });
}

export function formatTimeShort(iso: string, options?: FormatOptions): string {
  return new Date(iso).toLocaleTimeString(locale(), {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: options?.timeZone,
  });
}

export function formatDateShort(iso: string, options?: FormatOptions): string {
  return new Date(iso).toLocaleDateString(locale(), {
    day: '2-digit',
    month: 'short',
    timeZone: options?.timeZone,
  });
}

/** Numeric date with the year and no time, e.g. "08.12.2026". For single values outside lists. */
export function formatDateFull(iso: string, options?: FormatOptions): string {
  return new Date(iso).toLocaleDateString(locale(), {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: options?.timeZone,
  });
}

/** Compact date and time for a list cell, e.g. "08 gru, 12:44". */
export function formatDateTimeShort(iso: string, options?: FormatOptions): string {
  return `${formatDateShort(iso, options)}, ${formatTimeShort(iso, options)}`;
}

export function formatHeaderDate(options?: FormatOptions): string {
  return new Date()
    .toLocaleDateString(locale(), {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      timeZone: options?.timeZone,
    })
    .toUpperCase();
}

/** Whole days from now until `iso`, rounded up (NaN for an unparseable date).
 *  Shared by the countdown label below and by `daysLeftUntil` in accountDeletion. */
export function daysUntil(iso: string): number {
  return Math.ceil((Date.parse(iso) - Date.now()) / 86_400_000);
}

export function formatDaysUntil(iso: string): string {
  const days = daysUntil(iso);
  if (days <= 0) return i18n.t('common:relative.soon');
  if (days === 1) return i18n.t('common:relative.oneDay');
  return i18n.t('common:relative.days', { days });
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

export function formatRecency(iso: string): string {
  const then = new Date(iso);
  const days = Math.round((startOfDay(new Date()) - startOfDay(then)) / 86_400_000);
  if (days <= 0) return i18n.t('common:recency.today');
  if (days === 1) return i18n.t('common:recency.yesterday');
  if (days < 7) return i18n.t('common:recency.daysAgo', { days });
  return i18n.t('common:recency.onDate', {
    date: then.toLocaleDateString(locale(), { day: '2-digit', month: 'short' }),
  });
}

export function formatSessionWindow(
  startIso: string,
  endIso: string | null,
  options?: FormatOptions,
): string {
  const startDate = formatDateShort(startIso, options);
  const startTime = formatTimeShort(startIso, options);
  if (!endIso) return `${startDate}, ${startTime} - ${EMPTY_VALUE}`;
  const endDate = formatDateShort(endIso, options);
  const endTime = formatTimeShort(endIso, options);
  if (startDate === endDate) return `${startDate}, ${startTime} - ${endTime}`;
  return `${startDate}, ${startTime} - ${endDate}, ${endTime}`;
}

/** The full numeric window of a session, for places that are not a list row. */
export function formatSessionWindowFull(
  startIso: string,
  endIso: string | null,
  options?: FormatOptions,
): string {
  if (!endIso) return `${formatDate(startIso, options)} - ${EMPTY_VALUE}`;
  return `${formatDate(startIso, options)} - ${formatDate(endIso, options)}`;
}

/**
 * Chart axis label for a trend bucket. `bucketStart` is an API date such as "2026-12-08"
 * (a calendar day, so no timezone shift applies). Days and weeks show day and month in the
 * locale's numeric order ("08.12", "08/12"), months show month and year ("12.2026").
 */
export function formatBucketAxis(bucketStart: string, granularity: 'day' | 'week' | 'month'): string {
  const date = bucketDate(bucketStart);
  if (!date) return bucketStart;
  return date.toLocaleDateString(
    locale(),
    granularity === 'month'
      ? { month: '2-digit', year: 'numeric', timeZone: 'UTC' }
      : { day: '2-digit', month: '2-digit', timeZone: 'UTC' },
  );
}

/** Tooltip label for a trend bucket: the full date, or month and year for monthly data. */
export function formatBucketFull(bucketStart: string, granularity: 'day' | 'week' | 'month'): string {
  const date = bucketDate(bucketStart);
  if (!date) return bucketStart;
  return date.toLocaleDateString(
    locale(),
    granularity === 'month'
      ? { month: '2-digit', year: 'numeric', timeZone: 'UTC' }
      : { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' },
  );
}

function bucketDate(bucketStart: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(bucketStart);
  if (!m) return null;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}

export function formatPeriodDelta(total: number, previous: number): string | null {
  if (previous <= 0) return null;
  const delta = (total - previous) / previous;
  const up = delta >= 0;
  return `${up ? '+' : '-'}${Math.abs(Math.round(delta * 100))}%`;
}

export function formatAnalyticsPeriodSubtitle(days: number): string {
  return days === 0
    ? i18n.t('analytics:period.subtitleAll')
    : i18n.t('analytics:period.subtitleDays', { days });
}
