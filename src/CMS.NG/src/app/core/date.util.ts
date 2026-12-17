/**
 * Helpers for SQL `date` columns, exchanged with the API as 'yyyy-MM-dd' strings.
 * Always use local date components: `toISOString()` converts to UTC first and shifts the day for UTC+8 users.
 */

const pad = (n: number) => String(n).padStart(2, '0');

/** Date → 'yyyy-MM-dd' from its local components; null for null / invalid. */
export function toIsoDate(d: Date | null | undefined): string | null {
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 'yyyy-MM-dd' (an optional time part is ignored) → local-midnight Date; null for empty / malformed. */
export function parseIsoDate(value: string | null | undefined): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '');
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.getMonth() === Number(m[2]) - 1 ? d : null;
}

/** Same calendar day `years` later (Feb 29 → Feb 28 in non-leap years). */
export function addYears(d: Date, years: number): Date {
  const result = new Date(d.getFullYear() + years, d.getMonth(), 1);
  const lastDay = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate();
  result.setDate(Math.min(d.getDate(), lastDay));
  return result;
}

/** Today at local midnight. */
export function today(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

/** Local-midnight date `days` later (negative = earlier); safe across DST and month ends. */
export function addDays(d: Date, days: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
}

/** Monday (local midnight) of the Monday–Sunday week containing `d`. */
export function startOfWeek(d: Date): Date {
  return addDays(d, -((d.getDay() + 6) % 7));
}
