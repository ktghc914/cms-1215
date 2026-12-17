import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { Subject, of } from 'rxjs';

import { toIsoDate } from '../../../core/date.util';
import { TokenUsageReport } from '../token-report.model';
import { TOKEN_FILTERS, TOKEN_REPORT } from '../testing';
import { TokenReportService } from '../token-report.service';
import { TokenReportList } from './token-report-list';

describe('TokenReportList', () => {
  let fixture: ComponentFixture<TokenReportList>;
  let component: TokenReportList;
  let service: jasmine.SpyObj<TokenReportService>;

  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const rows = () =>
    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLTableRowElement>('tbody tr'));

  beforeEach(async () => {
    service = jasmine.createSpyObj<TokenReportService>('TokenReportService', ['daily', 'filters']);
    service.daily.and.callFake(() => of(structuredClone(TOKEN_REPORT)));
    service.filters.and.returnValue(of(structuredClone(TOKEN_FILTERS)));

    await TestBed.configureTestingModule({
      imports: [TokenReportList],
      providers: [
        provideNoopAnimations(),
        providePrimeNG(),
        MessageService,
        { provide: TokenReportService, useValue: service },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TokenReportList);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('queries the current month by default, renders rows and totals, tags unpriced rows, and re-queries on a filter change', () => {
    const now = new Date();
    const first = toIsoDate(new Date(now.getFullYear(), now.getMonth(), 1));
    const last = toIsoDate(new Date(now.getFullYear(), now.getMonth() + 1, 0));
    expect(service.daily).toHaveBeenCalledTimes(1);
    expect(service.daily.calls.mostRecent().args[0]).toEqual({
      from: first, to: last, userId: null, project: null, model: null,
    });

    // Two data rows, the second without a price.
    const dataRows = rows().filter((r) => r.querySelector('td[data-field=model]'));
    expect(dataRows.length).toBe(2);
    expect(dataRows[0].textContent).toContain('2026-12-01');
    expect(dataRows[0].textContent).toContain('a@x.com');
    expect(dataRows[0].textContent).toContain('o/one');
    expect(dataRows[0].textContent).toContain('1,000');
    expect(dataRows[0].querySelector('[data-testid=no-price]')).toBeNull();
    expect(dataRows[1].querySelector('[data-testid=no-price]')?.textContent).toContain('no price');

    // Totals row.
    const totals = (fixture.nativeElement as HTMLElement).querySelector('[data-testid=totals]')!;
    expect(totals.textContent).toContain('1,010');
    expect(totals.textContent).toContain('3,030');
    expect(totals.textContent).toContain('1.5');
    expect(text()).toContain('1 筆未計價');

    // Filter dropdowns come from /filters; changing one re-queries with it.
    expect(component.filterOptions().models).toEqual(['opus', 'newmodel']);
    component.filters.model = 'opus';
    component.search();
    expect(service.daily).toHaveBeenCalledTimes(2);
    expect(service.daily.calls.mostRecent().args[0].model).toBe('opus');
  });

  it('ignores a slow earlier response that arrives after a newer search', () => {
    const slow = new Subject<TokenUsageReport>();
    const fast = new Subject<TokenUsageReport>();
    service.daily.and.returnValues(slow, fast);

    component.search();
    component.search();
    const newer = structuredClone(TOKEN_REPORT);
    newer.totals.noPriceRows = 7;
    fast.next(newer);
    fast.complete();
    slow.next(structuredClone(TOKEN_REPORT));
    slow.complete();

    expect(slow.observed).toBeFalse();
    expect(component.report()?.totals.noPriceRows).toBe(7);
    expect(component.loading()).toBeFalse();
  });
});
