import { HttpErrorResponse } from '@angular/common/http';

import {
  TokenSummary,
  TokenSummaryEntry,
  TokenSummaryWindow,
} from '../token-report/token-summary.model';

/** Longest range the API accepts (days, both ends inclusive). */
export const MAX_RANGE_DAYS = 366;

/** The default window length, and the wording that goes with it. */
const DEFAULT_DAYS = 7;

export type DashboardState = 'none-yet' | 'empty' | 'empty-current' | 'unknown' | 'ok';

/** USD with two decimals and thousands separators, e.g. $1,234.50. */
export function money(value: number): string {
  return `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Days between two 'yyyy-MM-dd' strings, both ends inclusive. Calendar maths only, so DST cannot add an hour. */
export function dayCount(from: string, to: string): number {
  const utc = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((utc(to) - utc(from)) / 86_400_000) + 1;
}

/** Inline message for an unusable range, or null. Only checked once both dates are set. */
export function rangeProblem(from: Date | null, to: Date | null): string | null {
  if (!from || !to) return null;
  if (from.getTime() > to.getTime()) return '起日晚於迄日。';
  const days = Math.round((Date.UTC(to.getFullYear(), to.getMonth(), to.getDate())
    - Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())) / 86_400_000) + 1;
  return days > MAX_RANGE_DAYS ? `區間為 ${days} 天，上限為 ${MAX_RANGE_DAYS} 天。` : null;
}

/** Whether a window has any usage at all (priced or not). */
export function hasUsage(window: TokenSummaryWindow): boolean {
  return (
    window.noPriceRows > 0 ||
    (window.cost ?? 0) > 0 ||
    window.inputTokens + window.cacheWriteTokens + window.cacheReadTokens + window.outputTokens > 0
  );
}

/** Which of the page's states the summary puts it in. */
export function stateOf(s: TokenSummary): DashboardState {
  if (s.latestReportedDate === null) return 'none-yet';
  if (!hasUsage(s.current)) {
    return s.hasHistory && hasUsage(s.previous) ? 'empty-current' : 'empty';
  }
  return s.current.cost === null ? 'unknown' : 'ok';
}

/** The window's label and the previous one's, as used in the headline. */
export function windowLabels(s: TokenSummary): { current: string; previous: string; days: number } {
  const days = dayCount(s.current.from, s.current.to);
  const isDefault = days === DEFAULT_DAYS && s.current.to === s.today;
  return {
    days,
    current: isDefault ? `近 ${DEFAULT_DAYS} 天` : `${s.current.from} 至 ${s.current.to}`,
    previous: isDefault ? `前 ${DEFAULT_DAYS} 天` : `前 ${days} 天`,
  };
}

/** The one-sentence answer at the top of the page. Percentages are whole numbers; "under 1%" uses the raw value. */
export function headline(s: TokenSummary, filters: { project: string | null; model: string | null }): string {
  const labels = windowLabels(s);
  switch (stateOf(s)) {
    case 'none-yet':
      return '尚無用量回報。';
    case 'empty':
      return `${s.current.from} 至 ${s.current.to} 沒有用量。`;
    case 'empty-current':
      return s.previous.cost && s.previous.cost > 0
        ? `這 ${labels.days} 天沒有用量；${labels.previous}為 ${money(s.previous.cost)}`
        : `這 ${labels.days} 天沒有用量`;
    case 'unknown':
      return '費用未知：這些用量都沒有單價。';
    case 'ok':
      break;
  }

  let text = `${labels.current}：${money(s.current.cost ?? 0)}`;
  const percent = s.comparison.percent;
  switch (s.comparison.reason) {
    case 'ok':
      if (percent === null || Math.abs(percent) < 1) text += `，與${labels.previous}相近`;
      else text += `，較${labels.previous}${percent > 0 ? '上升' : '下降'} ${Math.round(Math.abs(percent))}%`;
      break;
    case 'no-history':
      text += '，歷史資料不足，無法比較';
      break;
    case 'previous-zero':
      text += `，${labels.previous}沒有可比較的計價用量`;
      break;
    case 'partial-pricing':
      text += '，無法比較：部分用量沒有單價';
      break;
    case 'previous-unknown':
      text += '，前期費用未知';
      break;
    case 'current-empty':
      break;
  }

  const driver = s.topDriver;
  if (driver && driver.share !== null && !(filters.project && filters.model)) {
    text += `；其中 ${Math.round(driver.share * 100)}% 為 ${driver.project} 的 ${driver.model}`;
  }
  if (s.current.to === s.today) text += '（含今日至目前）';
  return text;
}

/** How wide an entry's inline bar is (0..100): its share of the current priced cost. */
export function sharePercent(entry: TokenSummaryEntry, currentCost: number | null): number {
  if (entry.current === null || !currentCost || currentCost <= 0) return 0;
  return Math.max(0, Math.min(100, (entry.current / currentCost) * 100));
}

/** The "Change" and "%" cells of a breakdown row. Signs are printed, so colour is never the only cue. */
export function changeCells(entry: TokenSummaryEntry): { change: string; percent: string } {
  if (entry.current === null) return { change: '無單價', percent: '—' };
  if (entry.isNew) return { change: money(entry.delta ?? entry.current), percent: '新增' };
  if (entry.delta === null) return { change: '—', percent: '—' };

  const sign = entry.delta > 0 ? '+' : entry.delta < 0 ? '-' : '';
  const change = `${sign}${money(Math.abs(entry.delta))}`;
  if (entry.percent === null) return { change, percent: '—' };
  const pSign = entry.percent > 0 ? '+' : '';
  return { change, percent: `${pSign}${Math.round(entry.percent)}%` };
}

/** The sqlcmd line the banner and README give for loading prices. */
export const PRICE_COMMAND = 'sqlcmd -S ".\\SQLEXPRESS" -E -C -b -X -x -f 65001 -i database\\modelprice.sql';

export interface ErrorPanel {
  title: string;
  lines: string[];
  traceId: string | null;
  canRetry: boolean;
}

/** What the inline error panel says for each kind of failure. */
export function errorPanel(error: unknown): ErrorPanel {
  if (!(error instanceof HttpErrorResponse)) {
    return { title: '發生錯誤', lines: ['發生非預期的錯誤。'], traceId: null, canRetry: true };
  }
  const body = (error.error ?? {}) as {
    title?: string;
    traceId?: string;
    errors?: Record<string, string[]>;
  };

  if (error.status === 0) {
    return {
      title: '無法連線到 API',
      lines: ['請先啟動 API：在 src\\ 執行 dotnet run --project CMS.API，再按重試。'],
      traceId: null,
      canRetry: true,
    };
  }
  if (error.status === 400) {
    const messages = Object.values(body.errors ?? {}).flat();
    return {
      title: '日期區間被拒絕',
      lines: messages.length > 0 ? messages : [body.title ?? '請求內容不正確。'],
      traceId: null,
      canRetry: false,
    };
  }
  if (error.status === 403) {
    return {
      title: '沒有權限',
      lines: ['需要 Admin 角色才能檢視此儀表板。'],
      traceId: null,
      canRetry: false,
    };
  }
  return {
    title: error.status >= 500 ? '伺服器發生錯誤' : '請求失敗',
    lines: [body.title ?? `${error.status} ${error.statusText}`],
    traceId: error.status >= 500 ? (body.traceId ?? null) : null,
    canRetry: true,
  };
}

/** 'yyyy-MM-dd' → 'MM-dd' for the chart axis. */
export function axisLabel(iso: string): string {
  return iso.slice(5);
}
