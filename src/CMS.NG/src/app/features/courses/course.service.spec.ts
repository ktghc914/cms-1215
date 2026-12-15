import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env/environment';

import { LookupService } from '../../core/lookup.service';
import { CourseRequest } from './course.model';
import { CourseService } from './course.service';
import { CERTIFICATIONS, COURSES, COURSE_DETAIL, JOB_CATEGORIES } from './testing';

describe('CourseService', () => {
  const base = `${environment.apiBaseUrl}/courses`;
  let service: CourseService;
  let http: HttpTestingController;

  const request: CourseRequest = {
    pkid: 100,
    title: 'Azure 基礎',
    officialTitle: null,
    courseId: 'AZ-900',
    prodCourseId: 'AZ900',
    friendlyUrl: 'az-900',
    displayOrder: 1,
    partnerPkid: 1,
    courseGroupPkid: null,
    publishStatusPkid: 2,
    scheduleOn: '2025-01-10',
    scheduleOff: '2035-01-10',
    hour: 7,
    listPrice: 9000,
    learningCredit: 1.5,
    canRepeat: true,
    material: null,
    objective: null,
    target: null,
    prerequisites: null,
    outline: null,
    towardCertOrExam: null,
    note: null,
    otherInfo: null,
    certificationPkids: [1],
    jobCategoryPkids: [16],
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(CourseService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('getAll() GETs /courses', () => {
    service.getAll().subscribe((rows) => expect(rows.length).toBe(2));

    const req = http.expectOne(base);
    expect(req.request.method).toBe('GET');
    req.flush(COURSES);
  });

  it('query() POSTs the filter (dates as yyyy-MM-dd strings) to /courses/query', () => {
    const query = { partnerPkid: 1, scheduleOnFrom: '2025-01-01', canRepeat: true };
    service.query(query).subscribe();

    const req = http.expectOne(`${base}/query`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(query);
    req.flush([COURSES[1]]);
  });

  it('getById() GETs /courses/{pkid}', () => {
    service.getById(100).subscribe((c) => expect(c.outline).toBe('第一章\n第二章'));

    const req = http.expectOne(`${base}/100`);
    expect(req.request.method).toBe('GET');
    req.flush(COURSE_DETAIL);
  });

  it('create() POSTs the request body', () => {
    service.create(request).subscribe();

    const req = http.expectOne(base);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(request);
    req.flush({ ...COURSE_DETAIL, pkid: 5000 });
  });

  it('update() PUTs with the key in the body, not the URL', () => {
    service.update(request).subscribe();

    const req = http.expectOne(base);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body.pkid).toBe(100);
    req.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('delete() DELETEs /courses/{pkid}', () => {
    service.delete(101).subscribe();

    const req = http.expectOne(`${base}/101`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('LookupService.certifications() GETs /lookups/certifications', () => {
    TestBed.inject(LookupService)
      .certifications()
      .subscribe((rows) => expect(rows[0].title).toBe('Cisco Certified CCNA'));

    const req = http.expectOne(`${environment.apiBaseUrl}/lookups/certifications`);
    expect(req.request.method).toBe('GET');
    req.flush(CERTIFICATIONS);
  });

  it('LookupService.jobCategories() GETs /lookups/jobCategories', () => {
    TestBed.inject(LookupService)
      .jobCategories()
      .subscribe((rows) => expect(rows.length).toBe(2));

    const req = http.expectOne(`${environment.apiBaseUrl}/lookups/jobCategories`);
    expect(req.request.method).toBe('GET');
    req.flush(JOB_CATEGORIES);
  });
});
