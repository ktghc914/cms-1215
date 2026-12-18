import {
  TokenSummary,
  TokenSummaryDay,
  TokenSummaryEntry,
  TokenSummaryWindow,
} from '../token-report/token-summary.model';

/** Seven daily points starting at `from` (2026-12 days), all with the same cost. */
function days(startDay: number, cost: number | null): TokenSummaryDay[] {
  return Array.from({ length: 7 }, (_, i) => ({
    date: `2026-12-${String(startDay + i).padStart(2, '0')}`,
    cost,
    unpricedRows: cost === null ? 1 : 0,
  }));
}

export function windowOf(startDay: number, cost: number | null, over: Partial<TokenSummaryWindow> = {}): TokenSummaryWindow {
  return {
    from: `2026-12-${String(startDay).padStart(2, '0')}`,
    to: `2026-12-${String(startDay + 6).padStart(2, '0')}`,
    cost,
    noPriceRows: 0,
    unpricedModels: [],
    inputTokens: cost === 0 ? 0 : 1000,
    cacheWriteTokens: cost === 0 ? 0 : 200,
    cacheReadTokens: cost === 0 ? 0 : 30_000,
    outputTokens: cost === 0 ? 0 : 400,
    daily: days(startDay, cost === null ? null : cost === 0 ? 0 : cost / 7),
    ...over,
  };
}

export function entry(name: string, current: number | null, previous: number | null, over: Partial<TokenSummaryEntry> = {}): TokenSummaryEntry {
  const comparable = current !== null && previous !== null;
  const delta = comparable ? current - previous : null;
  return {
    name,
    current,
    previous,
    delta,
    percent: comparable && previous > 0 ? (delta! / previous) * 100 : null,
    isNew: comparable && previous === 0 && current > 0,
    unpricedRows: 0,
    ...over,
  };
}

/** Today is 2026-12-18; the current window is 12-12..18, the previous one 12-05..11; $20 now against $10 before. */
export function summary(over: Partial<TokenSummary> = {}): TokenSummary {
  return {
    today: '2026-12-18',
    current: windowOf(12, 20),
    previous: windowOf(5, 10),
    hasHistory: true,
    latestReportedDate: '2026-12-17',
    comparison: { delta: 10, percent: 100, reason: 'ok' },
    topDriver: { model: 'opus', project: 'o/one', cost: 15, share: 0.75 },
    byModel: [entry('opus', 15, 10), entry('sonnet', 5, 0)],
    byProject: [entry('o/one', 15, 10), entry('o/two', 5, 0)],
    ...over,
  };
}
