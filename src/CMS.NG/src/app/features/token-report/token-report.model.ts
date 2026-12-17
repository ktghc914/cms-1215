/** Query string of GET /api/TokenReport/daily; dates are 'yyyy-MM-dd'. Empty / null filters are not sent. */
export interface TokenReportQuery {
  from: string | null;
  to: string | null;
  userId: string | null;
  project: string | null;
  model: string | null;
}

export interface TokenUsageDailyRow {
  reportDate: string;
  userId: string;
  project: string;
  model: string;
  inputTokens: number;
  cacheWriteTokens: number;
  cacheReadTokens: number;
  outputTokens: number;
  /** null = the model had no price on that date. */
  cost: number | null;
}

export interface TokenUsageTotals {
  inputTokens: number;
  cacheWriteTokens: number;
  cacheReadTokens: number;
  outputTokens: number;
  /** Sum over priced rows only. */
  cost: number;
  /** Rows excluded from `cost` because they have no price. */
  noPriceRows: number;
}

export interface TokenUsageReport {
  rows: TokenUsageDailyRow[];
  totals: TokenUsageTotals;
}

export interface TokenUsageFilters {
  userIds: string[];
  projects: string[];
  models: string[];
}
