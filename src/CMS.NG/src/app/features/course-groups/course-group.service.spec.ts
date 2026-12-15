import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env/environment';

import { LookupService } from '../../core/lookup.service';
import { CourseGroupRequest } from './course-group.model';
import { CourseGroupService } from './course-group.service';
import { COURSE_GROUPS } from './testing';

describe('CourseGroupService', () => {
  const base = `${environment.apiBaseUrl}/courseGroups`;
  let service: CourseGroupService;
  let http: HttpTestingController;

  const request: CourseGroupRequest = { pkid: 38, description: '網頁設計系列' };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(CourseGroupService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('getAll() GETs /courseGroups', () => {
    service.getAll().subscribe((rows) => expect(rows.length).toBe(3));

    const req = http.expectOne(base);
    expect(req.request.method).toBe('GET');
    req.flush(COURSE_GROUPS);
  });

  it('query() POSTs the filter to /courseGroups/query', () => {
    service.query({ keyword: 'ITIL' }).subscribe();

    const req = http.expectOne(`${base}/query`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ keyword: 'ITIL' });
    req.flush([COURSE_GROUPS[2]]);
  });

  it('getById() GETs /courseGroups/{pkid}', () => {
    service.getById(15).subscribe((row) => expect(row.description).toBe('ITIL系列認證'));

    const req = http.expectOne(`${base}/15`);
    expect(req.request.method).toBe('GET');
    req.flush(COURSE_GROUPS[2]);
  });

  it('create() POSTs the request body', () => {
    service.create(request).subscribe();

    const req = http.expectOne(base);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(request);
    req.flush({ ...COURSE_GROUPS[1], ...request, pkid: 300 });
  });

  it('update() PUTs with the key in the body, not the URL', () => {
    service.update(request).subscribe();

    const req = http.expectOne(base);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body.pkid).toBe(38);
    req.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('delete() DELETEs /courseGroups/{pkid}', () => {
    service.delete(38).subscribe();

    const req = http.expectOne(`${base}/38`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('LookupService.courseGroups() GETs /lookups/courseGroups', () => {
    TestBed.inject(LookupService)
      .courseGroups()
      .subscribe((rows) => expect(rows[0].description).toBe('ITIL系列認證'));

    const req = http.expectOne(`${environment.apiBaseUrl}/lookups/courseGroups`);
    expect(req.request.method).toBe('GET');
    req.flush([{ pkid: 15, description: 'ITIL系列認證' }]);
  });
});
