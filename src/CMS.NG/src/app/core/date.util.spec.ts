import { addYears, parseIsoDate, toIsoDate } from './date.util';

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
