/**
 * Response of GET /api/TokenReport/summary. Dates are 'yyyy-MM-dd'. Every cost, delta and percent is null when the
 * API cannot state it honestly (unpriced usage, too little history); the page never turns a null into $0.
 */
export interface TokenSummary {
  /** Today in Asia/Taipei. */
  today: string;
  current: TokenSummaryWindow;
  previous: TokenSummaryWindow;
  hasHistory: boolean;
  latestReportedDate: string | null;
  comparison: TokenSummaryComparison;
  topDriver: TokenSummaryDriver | null;
  byModel: TokenSummaryEntry[];
  byProject: TokenSummaryEntry[];
}

export interface TokenSummaryWindow {
  from: string;
  to: string;
  /** 0 without rows, null when every row is unpriced, else the priced sum. */
  cost: number | null;
  noPriceRows: number;
  unpricedModels: { model: string; earliestDate: string }[];
  inputTokens: number;
  cacheWriteTokens: number;
  cacheReadTokens: number;
  outputTokens: number;
  daily: TokenSummaryDay[];
}

export interface TokenSummaryDay {
  date: string;
  cost: number | null;
  unpricedRows: number;
}

export type ComparisonReason =
  | 'ok'
  | 'no-history'
  | 'previous-unknown'
  | 'partial-pricing'
  | 'current-empty'
  | 'previous-zero';

export interface TokenSummaryComparison {
  delta: number | null;
  /** In percent units (12.5 means +12.5%); only set when `reason` is 'ok'. */
  percent: number | null;
  reason: ComparisonReason;
}

export interface TokenSummaryDriver {
  model: string;
  project: string;
  cost: number;
  /** 0..1 of the current priced cost; null when that total is 0. */
  share: number | null;
}

export interface TokenSummaryEntry {
  name: string;
  current: number | null;
  previous: number | null;
  delta: number | null;
  percent: number | null;
  isNew: boolean;
  unpricedRows: number;
}
