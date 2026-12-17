import { TokenUsageFilters, TokenUsageReport } from './token-report.model';

export const TOKEN_FILTERS: TokenUsageFilters = {
  userIds: ['a@x.com', 'b@x.com'],
  projects: ['o/one', 'o/two'],
  models: ['opus', 'newmodel'],
};

export const TOKEN_REPORT: TokenUsageReport = {
  rows: [
    {
      reportDate: '2026-12-01', userId: 'a@x.com', project: 'o/one', model: 'opus',
      inputTokens: 1000, cacheWriteTokens: 200, cacheReadTokens: 3000, outputTokens: 400, cost: 1.5,
    },
    {
      reportDate: '2026-12-02', userId: 'b@x.com', project: 'o/two', model: 'newmodel',
      inputTokens: 10, cacheWriteTokens: 20, cacheReadTokens: 30, outputTokens: 40, cost: null,
    },
  ],
  totals: {
    inputTokens: 1010, cacheWriteTokens: 220, cacheReadTokens: 3030, outputTokens: 440,
    cost: 1.5, noPriceRows: 1,
  },
};
