import { addDays, addYears, parseIsoDate, startOfWeek, toIsoDate } from './date.util';

describe('date.util weeks', () => {
  it('startOfWeek() returns the Monday for every day Monday–Sunday', () => {
    for (let day = 16; day <= 22; day++) {
      expect(toIsoDate(startOfWeek(new Date(2026, 2, day, 15)))).toBe('2026-03-16');
    }
  });

  it('startOfWeek() crosses month and year boundaries', () => {
    expect(toIsoDate(startOfWeek(new Date(2026, 0, 1)))).toBe('2025-12-29');
  });

  it('addDays() moves by calendar days at local midnight', () => {
    expect(toIsoDate(addDays(new Date(2026, 1, 27), 2))).toBe('2026-03-01');
    expect(toIsoDate(addDays(new Date(2026, 2, 16), -7))).toBe('2026-03-09');
    expect(addDays(new Date(2026, 2, 16, 13), 1).getHours()).toBe(0);
  });
});

describe('date.util', () => {
  it('toIsoDate() uses local components (no UTC shift)', () => {
    expect(toIsoDate(new Date(2026, 0, 1, 0, 30))).toBe('2026-01-01');
    expect(toIsoDate(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31');
  });

  it('toIsoDate() returns null for null or invalid dates', () => {
    expect(toIsoDate(null)).toBeNull();
    expect(toIsoDate(new Date('nope'))).toBeNull();
  });

  it('parseIsoDate() returns local midnight and ignores a time part', () => {
    const d = parseIsoDate('2026-03-05T00:00:00')!;
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 2, 5, 0]);
  });

  it('parseIsoDate() rejects empty and impossible dates', () => {
    expect(parseIsoDate(null)).toBeNull();
    expect(parseIsoDate('')).toBeNull();
    expect(parseIsoDate('2026-02-30')).toBeNull();
  });

  it('round-trips through parse and format', () => {
    expect(toIsoDate(parseIsoDate('2036-01-25'))).toBe('2036-01-25');
  });

  it('addYears() keeps the day and clamps Feb 29', () => {
    expect(toIsoDate(addYears(new Date(2026, 5, 3), 10))).toBe('2036-06-03');
    expect(toIsoDate(addYears(new Date(2028, 1, 29), 10))).toBe('2038-02-28');
  });
});
