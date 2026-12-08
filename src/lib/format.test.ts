import { test, expect, vi, afterEach } from 'vitest';
import {
  durationParts,
  EMPTY_VALUE,
  formatDuration,
  formatDurationOrZero,
  formatHours,
  formatHourTick,
  formatDate,
  formatTimeShort,
  formatDateShort,
  formatDaysUntil,
  formatRecency,
  formatDateFull,
  formatDateTimeShort,
  formatSessionWindowFull,
  formatBucketAxis,
  formatBucketFull,
} from './format';
import i18n from '../i18n';

afterEach(() => {
  vi.useRealTimers();
});

test('EMPTY_VALUE is a plain hyphen', () => {
  expect(EMPTY_VALUE).toBe('-');
});

test('formatDuration formats hours and minutes', () => {
  expect(formatDuration(0)).toBe(EMPTY_VALUE);
  expect(formatDuration(null)).toBe(EMPTY_VALUE);
  expect(formatDuration(45 * 60)).toBe('45m');
  expect(formatDuration(2 * 3600 + 30 * 60)).toBe('2h 30m');
});

test('formatDurationOrZero formats 0 as 0m and missing as placeholder', () => {
  expect(formatDurationOrZero(0)).toBe('0m');
  expect(formatDurationOrZero(null)).toBe(EMPTY_VALUE);
  expect(formatDurationOrZero(undefined)).toBe(EMPTY_VALUE);
  expect(formatDurationOrZero(NaN)).toBe(EMPTY_VALUE);
  expect(formatDurationOrZero(45 * 60)).toBe('45m');
  expect(formatDurationOrZero(3600)).toBe('1h 0m');
  expect(formatDurationOrZero(2 * 3600 + 30 * 60)).toBe('2h 30m');
});

test('formatHours converts seconds to one decimal hour', () => {
  expect(formatHours(3600)).toBe('1.0');
  expect(formatHours(5400)).toBe('1.5');
});

test('formatDate and formatTimeShort use Polish locale', () => {
  const iso = '2026-06-15T14:30:00Z';
  expect(formatDate(iso)).toMatch(/15[./]06[./]2026/);
  expect(formatTimeShort(iso)).toMatch(/\d{2}:\d{2}/);
  expect(formatDateShort(iso)).toMatch(/15/);
});

test('formatDate respects profile timezone', () => {
  const iso = '2026-06-15T22:30:00Z';
  const utc = formatTimeShort(iso, { timeZone: 'UTC' });
  const warsaw = formatTimeShort(iso, { timeZone: 'Europe/Warsaw' });
  expect(utc).not.toBe(warsaw);
});

test('formatDaysUntil returns Polish day labels', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-06-15T12:00:00Z'));

  expect(formatDaysUntil('2026-06-16T12:00:00Z')).toBe('1 dzień');
  expect(formatDaysUntil('2026-06-18T12:00:00Z')).toBe('3 dni');
  expect(formatDaysUntil('2026-06-15T11:00:00Z')).toBe('wkrótce');
});

test('formatRecency returns Polish relative play labels', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-06-15T12:00:00Z'));

  expect(formatRecency('2026-06-15T08:00:00Z')).toBe('grano dziś');
  expect(formatRecency('2026-06-14T08:00:00Z')).toBe('grano wczoraj');
  expect(formatRecency('2026-06-12T08:00:00Z')).toBe('grano 3 dni temu');
  expect(formatRecency('2026-05-20T08:00:00Z')).toMatch(/grano \d{2}/);
});

test('dates follow the active language, keeping day-first order and a 24h clock', async () => {
  const iso = '2026-06-15T14:30:00Z';
  expect(formatDateShort(iso, { timeZone: 'UTC' })).toBe('15 cze');

  await i18n.changeLanguage('en');
  expect(formatDateShort(iso, { timeZone: 'UTC' })).toBe('15 Jun');
  // en-GB, not en-US: day before month, and no AM/PM.
  expect(formatDate(iso, { timeZone: 'UTC' })).toMatch(/15\/06\/2026/);
  expect(formatTimeShort(iso, { timeZone: 'UTC' })).toBe('14:30');
});

test('relative labels follow the active language', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-06-15T12:00:00Z'));

  await i18n.changeLanguage('en');
  expect(formatDaysUntil('2026-06-18T12:00:00Z')).toBe('3 days');
  expect(formatRecency('2026-06-15T08:00:00Z')).toBe('played today');
});
test('formatHourTick adds the hour unit to chart ticks', () => {
  expect(formatHourTick(0)).toBe('0h');
  expect(formatHourTick(2.5)).toBe('2.5h');
});

test('durationParts splits hours and minutes', () => {
  expect(durationParts(5400)).toEqual([
    { value: 1, unit: 'h' },
    { value: 30, unit: 'm' },
  ]);
  expect(durationParts(59)).toEqual([{ value: 1, unit: 'm' }]);
  expect(durationParts(null)).toBeNull();
});

test('full dates are numeric with the year, short dates are compact', async () => {
  const iso = '2026-12-08T11:44:00Z';
  expect(formatDateFull(iso, { timeZone: 'Europe/Warsaw' })).toBe('08.12.2026');
  expect(formatDate(iso, { timeZone: 'Europe/Warsaw' })).toBe('08.12.2026, 12:44');
  expect(formatDateTimeShort(iso, { timeZone: 'Europe/Warsaw' })).toBe('08 gru, 12:44');
  await i18n.changeLanguage('en');
  expect(formatDateFull(iso, { timeZone: 'Europe/Warsaw' })).toBe('08/12/2026');
  expect(formatDate(iso, { timeZone: 'Europe/Warsaw' })).toBe('08/12/2026, 12:44');
  await i18n.changeLanguage('pl');
});

test('formatDateFull follows the given timezone across midnight', () => {
  const iso = '2026-12-08T23:30:00Z';
  expect(formatDateFull(iso, { timeZone: 'Europe/Warsaw' })).toBe('09.12.2026');
  expect(formatDateFull(iso, { timeZone: 'Europe/London' })).toBe('08.12.2026');
});

test('formatSessionWindowFull shows both ends in full', () => {
  expect(formatSessionWindowFull('2026-12-08T11:44:00Z', '2026-12-08T12:50:00Z', { timeZone: 'Europe/Warsaw' }))
    .toBe('08.12.2026, 12:44 - 08.12.2026, 13:50');
  expect(formatSessionWindowFull('2026-12-08T11:44:00Z', null, { timeZone: 'Europe/Warsaw' }))
    .toBe('08.12.2026, 12:44 - -');
});

test('trend bucket labels are numeric and locale ordered, never the raw API date', async () => {
  expect(formatBucketAxis('2026-12-08', 'day')).toBe('08.12');
  expect(formatBucketAxis('2026-12-08T00:00:00Z', 'week')).toBe('08.12');
  expect(formatBucketFull('2026-12-08', 'day')).toBe('08.12.2026');
  expect(formatBucketAxis('2026-12-01', 'month')).toBe('12.2026');
  expect(formatBucketFull('2026-12-01', 'month')).toBe('12.2026');
  await i18n.changeLanguage('en');
  expect(formatBucketAxis('2026-12-08', 'day')).toBe('08/12');
  expect(formatBucketAxis('2026-12-01', 'month')).toBe('12/2026');
  await i18n.changeLanguage('pl');
  expect(formatBucketAxis('garbage', 'day')).toBe('garbage');
});

test('durations round to the nearest minute, half a minute rounds up', () => {
  // 13:54 to 14:27 is 33 min, even when the stored seconds are 32 min 40 s.
  expect(formatDuration(32 * 60 + 40)).toBe('33m');
  expect(formatDuration(32 * 60 + 29)).toBe('32m');
  expect(formatDuration(30)).toBe('1m');
  expect(formatDuration(29)).toBe('0m');
  expect(formatDurationOrZero(30)).toBe('1m');
  expect(durationParts(30)).toEqual([{ value: 1, unit: 'm' }]);
});

test('rounding carries into the hour', () => {
  expect(formatDuration(3600 - 20)).toBe('1h 0m');
  expect(formatDuration(2 * 3600 - 31)).toBe('1h 59m');
  expect(formatDurationOrZero(3600 - 1)).toBe('1h 0m');
});
