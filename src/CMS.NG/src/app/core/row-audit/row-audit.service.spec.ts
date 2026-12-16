import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env/environment';

import { RowAuditService } from './row-audit.service';
import { ROW_AUDIT_TRAIL } from './testing';

describe('RowAuditService', () => {
  let service: RowAuditService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(RowAuditService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('GETs /rowaudit with tableName and pkid as query params', () => {
    let result: unknown;
    service.getByRecord('Course', 123).subscribe((r) => (result = r));

    const req = http.expectOne(`${environment.apiBaseUrl}/rowaudit?tableName=Course&pkid=123`);
    expect(req.request.method).toBe('GET');
    req.flush(ROW_AUDIT_TRAIL);
    expect(result).toEqual(ROW_AUDIT_TRAIL);
  });

  it('encodes the table name', () => {
    service.getByRecord('A&B', 1).subscribe();

    const req = http.expectOne((r) => r.url === `${environment.apiBaseUrl}/rowaudit`);
    expect(req.request.urlWithParams).toContain('tableName=A%26B');
    req.flush([]);
  });
});
