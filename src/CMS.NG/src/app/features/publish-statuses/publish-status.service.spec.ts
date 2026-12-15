import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env/environment';

import { PublishStatusRequest } from './publish-status.model';
import { PublishStatusService } from './publish-status.service';
import { STATUSES } from './testing';

describe('PublishStatusService', () => {
  const base = `${environment.apiBaseUrl}/publishStatuses`;
  let service: PublishStatusService;
  let http: HttpTestingController;

  const request: PublishStatusRequest = {
    pkid: 9,
    description: '審核中',
    isDraft: true,
    isPublished: false,
    isDiscontinued: false,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PublishStatusService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('getAll() GETs /publishStatuses', () => {
    service.getAll().subscribe((rows) => expect(rows.length).toBe(3));

    const req = http.expectOne(base);
    expect(req.request.method).toBe('GET');
    req.flush(STATUSES);
  });

  it('query() POSTs the filter to /publishStatuses/query', () => {
    service.query({ keyword: '上架', isPublished: true }).subscribe();

    const req = http.expectOne(`${base}/query`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ keyword: '上架', isPublished: true });
    req.flush([STATUSES[1]]);
  });

  it('getById() GETs /publishStatuses/{pkid}', () => {
    service.getById(2).subscribe((row) => expect(row.description).toBe('上架中'));

    const req = http.expectOne(`${base}/2`);
    expect(req.request.method).toBe('GET');
    req.flush(STATUSES[1]);
  });

  it('create() POSTs the request body', () => {
    service.create(request).subscribe();

    const req = http.expectOne(base);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(request);
    req.flush({ ...request, courseCount: 0, promotion2Count: 0 });
  });

  it('update() PUTs with the key in the body, not the URL', () => {
    service.update(request).subscribe();

    const req = http.expectOne(base);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body.pkid).toBe(9);
    req.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('delete() DELETEs /publishStatuses/{pkid}', () => {
    service.delete(3).subscribe();

    const req = http.expectOne(`${base}/3`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
  });
});
