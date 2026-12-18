import { HttpErrorResponse } from '@angular/common/http';

import {
  changeCells,
  dayCount,
  errorPanel,
  headline,
  money,
  rangeProblem,
  sharePercent,
  stateOf,
} from './token-dashboard.logic';
import { entry, summary, windowOf } from './testing';

const NO_FILTERS = { project: null, model: null };

describe('token dashboard logic', () => {
  describe('money and day counts', () => {
    it('formats USD with two decimals and thousands separators', () => {
      expect(money(0)).toBe('$0.00');
      expect(money(1234.5)).toBe('$1,234.50');
    });

    it('counts days with both ends inclusive', () => {
      expect(dayCount('2026-12-12', '2026-12-18')).toBe(7);
      expect(dayCount('2026-12-18', '2026-12-18')).toBe(1);
      expect(dayCount('2025-12-18', '2026-12-18')).toBe(366);
    });
  });

  describe('rangeProblem', () => {
    const d = (iso: string) => new Date(`${iso}T00:00:00`);

    it('is null until both dates are set', () => {
      expect(rangeProblem(d('2026-12-01'), null)).toBeNull();
      expect(rangeProblem(null, d('2026-12-01'))).toBeNull();
    });

    it('rejects a start after the end and a range over 366 days', () => {
      expect(rangeProblem(d('2026-12-10'), d('2026-12-01'))).toContain('晚於');
      expect(rangeProblem(d('2025-12-17'), d('2026-12-18'))).toContain('367 天');
    });

    it('accepts 366 days', () => {
      expect(rangeProblem(d('2025-12-18'), d('2026-12-18'))).toBeNull();
    });
  });

  describe('stateOf', () => {
    it('is none-yet when nothing was ever reported', () => {
      expect(stateOf(summary({ latestReportedDate: null, current: windowOf(12, 0), hasHistory: false }))).toBe('none-yet');
    });

    it('is empty when this range and the one before have no usage', () => {
      expect(stateOf(summary({ current: windowOf(12, 0), previous: windowOf(5, 0) }))).toBe('empty');
    });

    it('is empty-current when only the previous range has spend', () => {
      expect(stateOf(summary({ current: windowOf(12, 0) }))).toBe('empty-current');
    });

    it('is unknown when every row of the range is unpriced', () => {
      expect(stateOf(summary({ current: windowOf(12, null, { noPriceRows: 3 }) }))).toBe('unknown');
    });

    it('is ok otherwise', () => {
      expect(stateOf(summary())).toBe('ok');
    });
  });

  describe('headline', () => {
    it('says up with a whole-number percent, the top driver and today', () => {
      expect(headline(summary({ current: windowOf(12, 20, { to: '2026-12-18' }) }), NO_FILTERS)).toBe(
        '近 7 天：$20.00，較前 7 天上升 100%；其中 75% 為 o/one 的 opus（含今日至目前）',
      );
    });

    it('says down', () => {
      const s = summary({ comparison: { delta: -5, percent: -25.4, reason: 'ok' } });
      expect(headline(s, NO_FILTERS)).toContain('，較前 7 天下降 25%');
    });

    it('says about the same under 1% using the raw value, not the rounded one', () => {
      const s = summary({ comparison: { delta: 0.04, percent: 0.4, reason: 'ok' } });
      expect(headline(s, NO_FILTERS)).toContain('，與前 7 天相近');
      const s2 = summary({ comparison: { delta: 0.1, percent: 1.2, reason: 'ok' } });
      expect(headline(s2, NO_FILTERS)).toContain('，較前 7 天上升 1%');
    });

    it('says there is 歷史資料不足', () => {
      const s = summary({ hasHistory: false, comparison: { delta: null, percent: null, reason: 'no-history' } });
      expect(headline(s, NO_FILTERS)).toContain('，歷史資料不足，無法比較');
    });

    it('says nothing priced to compare with when the previous total is zero', () => {
      const s = summary({ comparison: { delta: 20, percent: null, reason: 'previous-zero' } });
      expect(headline(s, NO_FILTERS)).toContain('，前 7 天沒有可比較的計價用量');
    });

    it('says the comparison is unavailable when some usage has no price', () => {
      const s = summary({ comparison: { delta: null, percent: null, reason: 'partial-pricing' }, topDriver: null });
      expect(headline(s, NO_FILTERS)).toBe(
        '近 7 天：$20.00，無法比較：部分用量沒有單價（含今日至目前）',
      );
    });

    it('says the previous cost is unknown', () => {
      const s = summary({ comparison: { delta: null, percent: null, reason: 'previous-unknown' } });
      expect(headline(s, NO_FILTERS)).toContain('，前期費用未知');
    });

    it('names a custom range and its own length, with no today note', () => {
      const s = summary({
        current: windowOf(1, 20, { to: '2026-12-10', from: '2026-12-01' }),
        previous: windowOf(1, 10),
      });
      const text = headline(s, NO_FILTERS);
      expect(text).toContain('2026-12-01 至 2026-12-10：$20.00');
      expect(text).toContain('較前 10 天上升 100%');
      expect(text).not.toContain('含今日至目前');
    });

    it('leaves the driver out when both the project and the model are filtered', () => {
      expect(headline(summary(), { project: 'o/one', model: 'opus' })).not.toContain('o/one 的 opus');
      expect(headline(summary(), { project: 'o/one', model: null })).toContain('o/one 的 opus');
    });

    it('reports no usage and the previous spend for an empty current range', () => {
      const s = summary({ current: windowOf(12, 0), comparison: { delta: -10, percent: null, reason: 'current-empty' } });
      expect(headline(s, NO_FILTERS)).toBe('這 7 天沒有用量；前 7 天為 $10.00');
    });

    it('reports an empty range and an unpriced one without printing $0', () => {
      expect(headline(summary({ current: windowOf(12, 0), previous: windowOf(5, 0) }), NO_FILTERS)).toBe(
        '2026-12-12 至 2026-12-18 沒有用量。',
      );
      const unknown = summary({ current: windowOf(12, null, { noPriceRows: 2 }) });
      expect(headline(unknown, NO_FILTERS)).toBe('費用未知：這些用量都沒有單價。');
      expect(headline(summary({ latestReportedDate: null, current: windowOf(12, 0), hasHistory: false }), NO_FILTERS)).toBe(
        '尚無用量回報。',
      );
    });

    it('never prints Infinity or NaN', () => {
      for (const reason of ['ok', 'no-history', 'previous-zero', 'partial-pricing', 'previous-unknown'] as const) {
        const text = headline(summary({ comparison: { delta: null, percent: null, reason } }), NO_FILTERS);
        expect(text).not.toMatch(/Infinity|NaN/);
      }
    });
  });

  describe('breakdown cells', () => {
    it('prints signed changes and whole percents', () => {
      expect(changeCells(entry('a', 15, 10))).toEqual({ change: '+$5.00', percent: '+50%' });
      expect(changeCells(entry('a', 5, 10))).toEqual({ change: '-$5.00', percent: '-50%' });
      expect(changeCells(entry('a', 10, 10))).toEqual({ change: '$0.00', percent: '0%' });
    });

    it('marks a new entry, an unpriced one and an unknown comparison', () => {
      expect(changeCells(entry('a', 3, 0))).toEqual({ change: '$3.00', percent: '新增' });
      expect(changeCells(entry('a', null, 4))).toEqual({ change: '無單價', percent: '—' });
      expect(changeCells(entry('a', 6, null))).toEqual({ change: '—', percent: '—' });
    });

    it('sizes a share bar from the current cost and guards zero and unknown totals', () => {
      expect(sharePercent(entry('a', 5, 0), 20)).toBe(25);
      expect(sharePercent(entry('a', 5, 0), 0)).toBe(0);
      expect(sharePercent(entry('a', 5, 0), null)).toBe(0);
      expect(sharePercent(entry('a', null, 0), 20)).toBe(0);
    });
  });

  describe('errorPanel', () => {
    const http = (status: number, body: unknown = null) => new HttpErrorResponse({ status, error: body, statusText: 'x' });

    it('says to start the API when it cannot be reached, with Retry', () => {
      const panel = errorPanel(http(0));
      expect(panel.lines[0]).toContain('dotnet run --project CMS.API');
      expect(panel.canRetry).toBeTrue();
    });

    it('shows the field messages of a 400 and offers no Retry', () => {
      const panel = errorPanel(http(400, { errors: { From: ['from is after to'] } }));
      expect(panel.lines).toEqual(['from is after to']);
      expect(panel.canRetry).toBeFalse();
    });

    it('names the Admin role for a 403 and offers no Retry', () => {
      const panel = errorPanel(http(403));
      expect(panel.lines[0]).toContain('Admin 角色');
      expect(panel.canRetry).toBeFalse();
    });

    it('shows the trace id of a 500 and offers Retry', () => {
      const panel = errorPanel(http(500, { title: 'Server error', traceId: 'abc-123' }));
      expect(panel.traceId).toBe('abc-123');
      expect(panel.canRetry).toBeTrue();
    });
  });
});
