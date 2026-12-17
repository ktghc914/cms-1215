import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env/environment';

import { TokenReportService } from './token-report.service';
import { TOKEN_FILTERS, TOKEN_REPORT } from './testing';

describe('TokenReportService', () => {
  const base = `${environment.apiBaseUrl}/TokenReport`;
  let service: TokenReportService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(TokenReportService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('GETs /daily with every set filter as a query param', () => {
    let result: unknown;
    service
      .daily({ from: '2026-12-01', to: '2026-12-31', userId: 'a@x.com', project: 'o/one', model: 'opus' })
      .subscribe((r) => (result = r));

    const req = http.expectOne((r) => r.url === `${base}/daily`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('from')).toBe('2026-12-01');
    expect(req.request.params.get('to')).toBe('2026-12-31');
    expect(req.request.params.get('userId')).toBe('a@x.com');
    expect(req.request.params.get('project')).toBe('o/one');
    expect(req.request.params.get('model')).toBe('opus');
    req.flush(TOKEN_REPORT);
    expect(result).toEqual(TOKEN_REPORT);
  });

  it('omits null and empty filters from /daily', () => {
    service.daily({ from: '2026-12-01', to: null, userId: '', project: null, model: null }).subscribe();

    const req = http.expectOne((r) => r.url === `${base}/daily`);
    expect(req.request.params.keys()).toEqual(['from']);
    req.flush(TOKEN_REPORT);
  });

  it('GETs /filters', () => {
    let result: unknown;
    service.filters().subscribe((r) => (result = r));

    const req = http.expectOne(`${base}/filters`);
    expect(req.request.method).toBe('GET');
    req.flush(TOKEN_FILTERS);
    expect(result).toEqual(TOKEN_FILTERS);
  });
});
