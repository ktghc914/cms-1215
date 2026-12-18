import { HttpErrorResponse } from '@angular/common/http';
import { Component, input } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { UIChart } from 'primeng/chart';
import { providePrimeNG } from 'primeng/config';
import { Subject, of, throwError } from 'rxjs';

import { TokenReportService } from '../token-report/token-report.service';
import { TOKEN_FILTERS } from '../token-report/testing';
import { TokenSummary } from '../token-report/token-summary.model';
import { TokenDashboard } from './token-dashboard';
import { entry, summary, windowOf } from './testing';

/** Stands in for p-chart so the specs never draw on a canvas. */
@Component({ selector: 'p-chart', template: '<canvas></canvas>' })
class StubChart {
  readonly type = input<string>();
  readonly data = input<unknown>();
  readonly options = input<unknown>();
  readonly height = input<string>();
  readonly ariaLabel = input<string>();
}

describe('TokenDashboard', () => {
  let fixture: ComponentFixture<TokenDashboard>;
  let component: TokenDashboard;
  let service: jasmine.SpyObj<TokenReportService>;
  let messages: MessageService;

  const el = () => fixture.nativeElement as HTMLElement;
  const text = (testId: string) => el().querySelector(`[data-testid=${testId}]`)?.textContent?.replace(/\s+/g, ' ').trim();
  const lastQuery = () => service.summary.calls.mostRecent().args[0];
  const iso = (d: Date | null) =>
    d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : null;

  function create(response: TokenSummary | (() => ReturnType<TokenReportService['summary']>) = summary()): void {
    service.summary.and.callFake(() => (typeof response === 'function' ? response() : of(structuredClone(response))));
    fixture = TestBed.createComponent(TokenDashboard);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  const http = (status: number, body: unknown = null) =>
    throwError(() => new HttpErrorResponse({ status, error: body, statusText: 'x' }));

  beforeEach(async () => {
    service = jasmine.createSpyObj<TokenReportService>('TokenReportService', ['summary', 'filters', 'daily']);
    service.filters.and.returnValue(of(TOKEN_FILTERS));

    await TestBed.configureTestingModule({
      imports: [TokenDashboard],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        providePrimeNG(),
        MessageService,
        { provide: TokenReportService, useValue: service },
      ],
    })
      .overrideComponent(TokenDashboard, { remove: { imports: [UIChart] }, add: { imports: [StubChart] } })
      .compileComponents();

    messages = TestBed.inject(MessageService);
  });

  describe('loading', () => {
    it('sends no dates on the first load, shows skeletons, then fills the pickers from the returned window', () => {
      const pending = new Subject<TokenSummary>();
      create(() => pending);

      expect(lastQuery()).toEqual({ from: null, to: null, userId: null, project: null, model: null });
      expect(el().querySelector('[data-testid=skeleton]')).not.toBeNull();

      pending.next(summary());
      pending.complete();
      fixture.detectChanges();

      expect(el().querySelector('[data-testid=skeleton]')).toBeNull();
      expect(iso(component.filters.from)).toBe('2026-12-12');
      expect(iso(component.filters.to)).toBe('2026-12-18');
    });

    it('shows the headline, the tiles and the caveats', () => {
      create();

      expect(text('headline')).toBe(
        'Last 7 days: $20.00, up 100% vs the 7 days before; 75% is opus on o/one (includes today so far)',
      );
      expect(text('tile-current')).toBe('$20.00');
      expect(text('tile-previous')).toBe('$10.00');
      expect(text('tile-tokens')).toBe('31,600');
      expect(text('meta')).toContain('Latest reported date: 2026-12-17');
      expect(text('meta')).toContain('Estimate at list price');
      expect(text('caveats')).toContain('1-hour rate');
      expect(text('caveats')).toContain('Today is partial');
    });

    it('links to the plain usage report', () => {
      create();

      expect(el().querySelector('[data-testid=report-link]')?.getAttribute('href')).toBe('/token-report');
    });

    it('keeps the old content, dimmed with a notice, while a reload is running', () => {
      create();
      const pending = new Subject<TokenSummary>();
      service.summary.and.callFake(() => pending);

      component.onFilterChange();
      fixture.detectChanges();

      expect(el().querySelector('[data-testid=headline]')).not.toBeNull();
      expect(el().querySelector('[data-testid=reloading]')).not.toBeNull();
      expect(el().querySelector('section.dimmed')).not.toBeNull();
      expect(el().querySelector('[data-testid=skeleton]')).toBeNull();
    });

    it('ignores a slow response that arrives after a newer one', () => {
      const first = new Subject<TokenSummary>();
      const second = new Subject<TokenSummary>();
      create(() => first);
      service.summary.and.callFake(() => second);

      component.onFilterChange();                                                    // cancels `first`
      second.next(summary({ current: windowOf(12, 99) }));
      first.next(summary({ current: windowOf(12, 1) }));                             // stale: must be ignored
      fixture.detectChanges();

      expect(text('tile-current')).toBe('$99.00');
    });
  });

  describe('dates and filters', () => {
    it('sends both dates after a picker is edited', () => {
      create();
      component.filters.from = new Date(2026, 11, 1);

      component.onDateChange();

      expect(lastQuery().from).toBe('2026-12-01');
      expect(lastQuery().to).toBe('2026-12-18');
    });

    it('goes back to the default window, sending no dates, when a date is cleared', () => {
      create();
      component.filters.to = null;

      component.onDateChange();

      expect(lastQuery().from).toBeNull();
      expect(lastQuery().to).toBeNull();
      expect(component.filters.from).not.toBeNull();   // refilled from the response
    });

    it('shows a message and sends no request when from is after to', () => {
      create();
      service.summary.calls.reset();
      component.filters.from = new Date(2026, 11, 20);

      component.onDateChange();
      fixture.detectChanges();

      expect(service.summary).not.toHaveBeenCalled();
      expect(text('range-message')).toContain('after the end date');
    });

    it('shows a message and sends no request for a range over 366 days', () => {
      create();
      service.summary.calls.reset();
      component.filters.from = new Date(2025, 11, 17);

      component.onDateChange();
      fixture.detectChanges();

      expect(service.summary).not.toHaveBeenCalled();
      expect(text('range-message')).toContain('367 days');
    });

    it('does not reload on a filter change while the range is invalid, and recovers when it is fixed', () => {
      create();
      component.filters.from = new Date(2026, 11, 20);
      component.onDateChange();
      service.summary.calls.reset();

      component.onFilterChange();
      expect(service.summary).not.toHaveBeenCalled();

      component.filters.from = new Date(2026, 11, 10);
      component.onDateChange();
      expect(service.summary).toHaveBeenCalledTimes(1);
    });

    it('keeps the dates on screen when a user, project or model filter changes', () => {
      create();
      component.filters.project = 'o/one';

      component.onFilterChange();

      expect(lastQuery()).toEqual({ from: '2026-12-12', to: '2026-12-18', userId: null, project: 'o/one', model: null });
    });

    it('leaves the driver out of the headline when both project and model are filtered', () => {
      create();
      expect(text('headline')).toContain('is opus on');

      component.filters.project = 'o/one';
      component.filters.model = 'opus';
      component.onFilterChange();   // reloads; the headline follows the filters the summary was loaded with
      fixture.detectChanges();

      expect(text('headline')).not.toContain('is opus on');
    });
  });

  describe('states', () => {
    it('says nothing has been reported yet, with the spool hint and no tiles', () => {
      create(summary({ latestReportedDate: null, current: windowOf(12, 0), previous: windowOf(5, 0), hasHistory: false }));

      expect(text('headline')).toBe('No usage reported yet.');
      expect(text('empty-note')).toContain('~/.claude/token-report-spool');
      expect(el().querySelector('[data-testid=tiles]')).toBeNull();
      expect(el().querySelector('[data-testid=chart-box]')).toBeNull();
    });

    it('names the latest reported date for an empty range and hides tiles, chart and tables', () => {
      create(summary({ current: windowOf(12, 0), previous: windowOf(5, 0) }));

      expect(text('headline')).toBe('No usage from 2026-12-12 to 2026-12-18.');
      expect(text('empty-note')).toContain('Latest reported date: 2026-12-17');
      expect(el().querySelector('[data-testid=tiles]')).toBeNull();
    });

    it('keeps tiles, chart and tables when only the current range is empty', () => {
      create(summary({
        current: windowOf(12, 0),
        comparison: { delta: -10, percent: null, reason: 'current-empty' },
        topDriver: null,
        byModel: [entry('opus', 0, 10)],
        byProject: [entry('o/one', 0, 10)],
      }));

      expect(text('headline')).toBe('No usage in these 7 days; $10.00 in the 7 days before');
      expect(el().querySelector('[data-testid=tiles]')).not.toBeNull();
      expect(el().querySelector('[data-testid=chart-box]')).not.toBeNull();
    });

    it('shows cost unknown, "—" tiles and "no price" cells, never $0.00, when nothing is priced', () => {
      create(summary({
        current: windowOf(12, null, { noPriceRows: 2, unpricedModels: [{ model: 'newmodel', earliestDate: '2026-12-13' }] }),
        comparison: { delta: null, percent: null, reason: 'partial-pricing' },
        topDriver: null,
        byModel: [entry('newmodel', null, 0, { unpricedRows: 2 })],
        byProject: [entry('o/one', null, 0, { unpricedRows: 2 })],
      }));

      expect(text('headline')).toBe('Cost unknown: none of this usage has a price.');
      expect(text('tile-current')).toBe('—');
      expect(text('by-model')).toContain('no price');
      expect(text('by-model')).not.toContain('$0.00 ');
    });

    it('hides the previous tile and the dashed line when there is not enough history', () => {
      create(summary({
        hasHistory: false,
        previous: windowOf(5, null, { daily: [] }),
        comparison: { delta: null, percent: null, reason: 'no-history' },
        byModel: [entry('opus', 20, null)],
        byProject: [entry('o/one', 20, null)],
      }));

      expect(text('tile-previous')).toBe('—');
      expect(text('headline')).toContain('not enough history to compare');
      expect(component.chartData().datasets.length).toBe(1);
      expect(text('meta')).not.toContain('Previous:');
    });
  });

  describe('banner', () => {
    it('lists the unpriced models with their earliest dates and the command to run', () => {
      create(summary({
        current: windowOf(12, 20, { noPriceRows: 1, unpricedModels: [{ model: 'newmodel', earliestDate: '2026-12-13' }] }),
        previous: windowOf(5, 10, { noPriceRows: 1, unpricedModels: [{ model: 'NewModel', earliestDate: '2026-12-06' }] }),
        comparison: { delta: null, percent: null, reason: 'partial-pricing' },
      }));

      const banner = text('unpriced-banner')!;
      expect(banner).toContain('1 rows in the current window and 1 in the previous one');
      expect(banner).toContain('earliest unpriced date 2026-12-06');   // one entry per model, earliest date wins
      expect(banner).toContain('clear them before choosing EffectiveFrom');
      expect(banner).toContain('sqlcmd -S ".\\SQLEXPRESS" -E -C -b -X -x -f 65001 -i database\\modelprice.sql');
      expect(el().querySelectorAll('[data-testid=unpriced-banner] li').length).toBe(1);
    });

    it('is absent when every row is priced', () => {
      create();

      expect(el().querySelector('[data-testid=unpriced-banner]')).toBeNull();
    });
  });

  describe('breakdowns', () => {
    it('prints signed changes, new entries and a share bar', () => {
      create();

      const model = text('by-model')!;
      expect(model).toContain('opus');
      expect(model).toContain('+$5.00');
      expect(model).toContain('+50%');
      expect(model).toContain('new');
      expect(el().querySelectorAll('[data-testid=by-model] .bar').length).toBe(2);
    });

    it('gives every column header a scope and every name a tooltip', () => {
      create();

      const headers = Array.from(el().querySelectorAll('[data-testid=by-model] th'));
      expect(headers.length).toBeGreaterThan(0);
      expect(headers.every((th) => th.getAttribute('scope') === 'col')).toBeTrue();
      expect(el().querySelector('[data-testid=by-model] td.name')?.getAttribute('title')).toBe('opus');
    });
  });

  describe('chart', () => {
    it('draws today hollow and the previous window dashed, aligned by day', () => {
      create();

      const data = component.chartData();
      expect(data.datasets.length).toBe(2);
      expect(data.labels?.[0]).toBe('12-12');
      expect((data.datasets[0].pointBackgroundColor as string[])[6]).toBe('#ffffff');
      expect((data.datasets[1] as { borderDash?: number[] }).borderDash).toEqual([6, 4]);
      expect(data.datasets[0].data.length).toBe(data.datasets[1].data.length);
    });

    it('leaves a gap, not zero, for a day whose usage is unpriced', () => {
      const s = summary();
      s.current.daily[2] = { date: '2026-12-14', cost: null, unpricedRows: 1 };
      create(s);

      expect(component.chartData().datasets[0].data[2]).toBeNull();
    });

    it('labels the canvas and gives screen readers the daily values', () => {
      create();

      expect(component.chartLabel()).toBe('Daily cost, 2026-12-12 to 2026-12-18, against 2026-12-05 to 2026-12-11');
      expect(el().querySelectorAll('[data-testid=daily-table] tbody tr').length).toBe(7);
    });

    it('shows both dates in the tooltip title', () => {
      create();

      const title = component.chartOptions().plugins?.tooltip?.callbacks?.title as (items: { dataIndex: number }[]) => string;
      expect(title([{ dataIndex: 0 }])).toBe('2026-12-12 (previous: 2026-12-05)');
    });
  });

  describe('errors', () => {
    it('shows the start-the-API hint with Retry when the API is down, and clears the old numbers', () => {
      create();
      service.summary.and.returnValue(http(0));
      const toast = spyOn(messages, 'add');

      component.onFilterChange();
      fixture.detectChanges();

      expect(text('error-panel')).toContain('dotnet run --project CMS.API');
      expect(el().querySelector('[data-testid=retry]')).not.toBeNull();
      expect(el().querySelector('[data-testid=headline]')).toBeNull();
      expect(toast).toHaveBeenCalled();
    });

    it('shows the field messages of a 400 with no Retry', () => {
      create(() => http(400, { errors: { From: ['from is after to'] } }));

      expect(text('error-panel')).toContain('from is after to');
      expect(el().querySelector('[data-testid=retry]')).toBeNull();
    });

    it('names the Admin role for a 403 with no Retry', () => {
      create(() => http(403));

      expect(text('error-panel')).toContain('Admin role');
      expect(el().querySelector('[data-testid=retry]')).toBeNull();
    });

    it('shows the trace id of a 500 and retries the request', () => {
      create(() => http(500, { title: 'Server error', traceId: 'abc-123' }));
      expect(text('error-panel')).toContain('abc-123');

      service.summary.and.returnValue(of(summary()));
      (el().querySelector('[data-testid=retry] button') as HTMLButtonElement).click();
      fixture.detectChanges();

      expect(el().querySelector('[data-testid=error-panel]')).toBeNull();
      expect(text('headline')).toContain('Last 7 days');
    });

    it('does not toast a 5xx a second time (the interceptor already did)', () => {
      const toast = spyOn(messages, 'add');
      create(() => http(500, { title: 'Server error' }));

      expect(toast).not.toHaveBeenCalled();
    });
  });
});
