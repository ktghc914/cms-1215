import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env/environment';

import { PartnerRequest } from './partner.model';
import { PartnerService } from './partner.service';
import { PARTNERS } from './testing';

describe('PartnerService', () => {
  const base = `${environment.apiBaseUrl}/partners`;
  let service: PartnerService;
  let http: HttpTestingController;

  const request: PartnerRequest = {
    pkid: 123,
    name: '微軟課程',
    appKey: 'MS',
    nameOnPartnerMenu: 'Microsoft',
    nameOnCourseDetailPage: 'Microsoft',
    displayOrder: 5,
    imageFilename: null,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PartnerService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('getAll() GETs /partners', () => {
    service.getAll().subscribe((rows) => expect(rows.length).toBe(3));

    const req = http.expectOne(base);
    expect(req.request.method).toBe('GET');
    req.flush(PARTNERS);
  });

  it('query() POSTs the filter to /partners/query', () => {
    service.query({ keyword: 'ISO' }).subscribe();

    const req = http.expectOne(`${base}/query`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ keyword: 'ISO' });
    req.flush([PARTNERS[1]]);
  });

  it('getById() GETs /partners/{pkid}', () => {
    service.getById(107).subscribe((row) => expect(row.appKey).toBe('ISO'));

    const req = http.expectOne(`${base}/107`);
    expect(req.request.method).toBe('GET');
    req.flush(PARTNERS[1]);
  });

  it('create() POSTs the request body', () => {
    service.create(request).subscribe();

    const req = http.expectOne(base);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(request);
    req.flush({ ...PARTNERS[0], ...request, pkid: 200 });
  });

  it('update() PUTs with the key in the body, not the URL', () => {
    service.update(request).subscribe();

    const req = http.expectOne(base);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body.pkid).toBe(123);
    req.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('delete() DELETEs /partners/{pkid}', () => {
    service.delete(131).subscribe();

    const req = http.expectOne(`${base}/131`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
  });
});
