import { beforeEach, expect, test } from 'vitest';
import i18n from '../i18n';
import {
  buildMonthMatrix,
  daysInMonth,
  formatLocalValue,
  isoToZonedValue,
  zonedValueToDate,
  resolveTimeZone,
  browserTimeZone,
  parseLocalValue,
  shiftDay,
  toLocalValue,
} from './dateTime';

beforeEach(async () => {
  await i18n.changeLanguage('pl');
});

test('parses and formats the datetime-local string round trip', () => {
  const p = parseLocalValue('2026-11-17T20:54');
  expect(p).toEqual({ year: 2026, month: 10, day: 17, hours: 20, minutes: 54 });
  expect(toLocalValue(p!)).toBe('2026-11-17T20:54');
});

test('rejects empty and impossible values', () => {
  expect(parseLocalValue('')).toBeNull();
  expect(parseLocalValue('2026-02-30T10:00')).toBeNull();
  expect(parseLocalValue('2026-13-01T10:00')).toBeNull();
  expect(parseLocalValue('2026-11-17T24:00')).toBeNull();
});

test('month matrix starts on Monday and pads to full weeks', () => {
  // 1 November 2026 is a Sunday.
  const rows = buildMonthMatrix(2026, 10);
  expect(rows[0]).toEqual([null, null, null, null, null, null, 1]);
  expect(rows.every((r) => r.length === 7)).toBe(true);
  expect(rows.flat().filter((d) => d !== null)).toHaveLength(30);
});

test('daysInMonth handles leap years', () => {
  expect(daysInMonth(2028, 1)).toBe(29);
  expect(daysInMonth(2026, 1)).toBe(28);
});

test('shiftDay crosses month and year edges', () => {
  expect(shiftDay(2026, 11, 31, 1)).toEqual({ year: 2027, month: 0, day: 1 });
  expect(shiftDay(2026, 2, 1, -1)).toEqual({ year: 2026, month: 1, day: 28 });
});

test('formats in the app language with a 24 hour clock', async () => {
  expect(formatLocalValue('2026-11-17T20:54')).toBe('17.11.2026, 20:54');
  await i18n.changeLanguage('en');
  expect(formatLocalValue('2026-11-17T08:05')).toBe('17/11/2026, 08:05');
  expect(formatLocalValue('')).toBeNull();
});

test('isoToZonedValue reads an instant on the wall clock of the given zone', () => {
  // 08 Dec 2026 11:44 UTC is 12:44 in Warsaw (CET) and 11:44 in London (GMT).
  expect(isoToZonedValue('2026-12-08T11:44:00Z', 'Europe/Warsaw')).toBe('2026-12-08T12:44');
  expect(isoToZonedValue('2026-12-08T11:44:00Z', 'Europe/London')).toBe('2026-12-08T11:44');
  // Summer time: CEST is UTC+2.
  expect(isoToZonedValue('2026-07-01T10:00:00Z', 'Europe/Warsaw')).toBe('2026-07-01T12:00');
  expect(isoToZonedValue('', 'Europe/Warsaw')).toBe('');
  expect(isoToZonedValue('not a date', 'Europe/Warsaw')).toBe('');
});

test('isoToZonedValue shows midnight as 00:00 rather than 24:00', () => {
  expect(isoToZonedValue('2026-12-07T23:05:00Z', 'Europe/Warsaw')).toBe('2026-12-08T00:05');
});

test('zonedValueToDate is the inverse of isoToZonedValue', () => {
  expect(zonedValueToDate('2026-12-08T12:44', 'Europe/Warsaw')?.toISOString()).toBe('2026-12-08T11:44:00.000Z');
  expect(zonedValueToDate('2026-07-01T12:00', 'Europe/Warsaw')?.toISOString()).toBe('2026-07-01T10:00:00.000Z');
  expect(zonedValueToDate('2026-12-08T12:44', 'America/New_York')?.toISOString()).toBe('2026-12-08T17:44:00.000Z');
  expect(zonedValueToDate('', 'Europe/Warsaw')).toBeNull();
});

test('zonedValueToDate round trips every quarter hour across the Warsaw spring change', () => {
  // 2026: clocks go forward on 29 Mar. A wall clock inside the skipped hour does not exist,
  // so only existing wall clocks are required to round trip.
  const start = Date.UTC(2026, 2, 28, 0, 0);
  const end = Date.UTC(2026, 2, 30, 0, 0);
  for (let ms = start; ms < end; ms += 15 * 60_000) {
    const iso = new Date(ms).toISOString();
    expect(zonedValueToDate(isoToZonedValue(iso, 'Europe/Warsaw'), 'Europe/Warsaw')?.toISOString()).toBe(iso);
  }
});

test('the repeated hour in Warsaw on 25 Oct keeps the stored instant, either occurrence', () => {
  // 00:30Z is 02:30 CEST (first), 01:30Z is 02:30 CET (second).
  const first = '2026-10-25T00:30:00.000Z';
  const second = '2026-10-25T01:30:00.000Z';
  expect(isoToZonedValue(first, 'Europe/Warsaw')).toBe('2026-10-25T02:30');
  expect(isoToZonedValue(second, 'Europe/Warsaw')).toBe('2026-10-25T02:30');
  expect(zonedValueToDate('2026-10-25T02:30', 'Europe/Warsaw', first)?.toISOString()).toBe(first);
  expect(zonedValueToDate('2026-10-25T02:30', 'Europe/Warsaw', second)?.toISOString()).toBe(second);
  // Without a stored instant the earlier occurrence is used.
  expect(zonedValueToDate('2026-10-25T02:30', 'Europe/Warsaw')?.toISOString()).toBe(first);
  // A stored instant that shows another clock does not win.
  expect(zonedValueToDate('2026-10-25T02:30', 'Europe/Warsaw', '2026-10-25T05:00:00Z')?.toISOString()).toBe(first);
});

test('every quarter hour of the repeated hour in Warsaw round trips when the stored instant is given', () => {
  for (let ms = Date.UTC(2026, 9, 24, 22, 0); ms < Date.UTC(2026, 9, 25, 2, 0); ms += 15 * 60_000) {
    const iso = new Date(ms).toISOString();
    expect(zonedValueToDate(isoToZonedValue(iso, 'Europe/Warsaw'), 'Europe/Warsaw', iso)?.toISOString()).toBe(iso);
  }
});

test('the repeated hour in New York on 1 Nov keeps the stored instant, either occurrence', () => {
  // 05:30Z is 01:30 EDT (first), 06:30Z is 01:30 EST (second).
  const first = '2026-11-01T05:30:00.000Z';
  const second = '2026-11-01T06:30:00.000Z';
  expect(isoToZonedValue(first, 'America/New_York')).toBe('2026-11-01T01:30');
  expect(isoToZonedValue(second, 'America/New_York')).toBe('2026-11-01T01:30');
  expect(zonedValueToDate('2026-11-01T01:30', 'America/New_York', first)?.toISOString()).toBe(first);
  expect(zonedValueToDate('2026-11-01T01:30', 'America/New_York', second)?.toISOString()).toBe(second);
  expect(zonedValueToDate('2026-11-01T01:30', 'America/New_York')?.toISOString()).toBe(first);
});

test('a stored instant with seconds is returned with its seconds', () => {
  const stored = '2026-10-25T01:30:42.000Z';
  expect(zonedValueToDate('2026-10-25T02:30', 'Europe/Warsaw', stored)?.toISOString()).toBe(stored);
});

test('a wall clock in the spring gap resolves just after the gap in Warsaw and in New York', () => {
  // Warsaw: 02:30 on 29 Mar 2026 does not exist, the clocks jump to 03:00 CEST = 01:00 UTC.
  const warsaw = zonedValueToDate('2026-03-29T02:30', 'Europe/Warsaw')!;
  expect(warsaw.toISOString()).toBe('2026-03-29T01:00:00.000Z');
  expect(isoToZonedValue(warsaw.toISOString(), 'Europe/Warsaw')).toBe('2026-03-29T03:00');
  // New York: 02:30 on 8 Mar 2026 does not exist, the clocks jump to 03:00 EDT = 07:00 UTC.
  const ny = zonedValueToDate('2026-03-08T02:30', 'America/New_York')!;
  expect(ny.toISOString()).toBe('2026-03-08T07:00:00.000Z');
  expect(isoToZonedValue(ny.toISOString(), 'America/New_York')).toBe('2026-03-08T03:00');
});

test('resolveTimeZone falls back to the browser zone for a missing or invalid name', () => {
  expect(resolveTimeZone('Europe/Warsaw')).toBe('Europe/Warsaw');
  expect(resolveTimeZone('Mars/Olympus')).toBe(browserTimeZone());
  expect(resolveTimeZone(null)).toBe(browserTimeZone());
});
