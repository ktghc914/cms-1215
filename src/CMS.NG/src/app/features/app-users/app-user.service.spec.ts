import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env/environment';

import { LookupService } from '../../core/lookup.service';
import { AppUserRequest } from './app-user.model';
import { AppUserService } from './app-user.service';
import { ROLES, USERS } from './testing';

describe('AppUserService', () => {
  const base = `${environment.apiBaseUrl}/appUsers`;
  let service: AppUserService;
  let http: HttpTestingController;

  const request: AppUserRequest = {
    pkid: 0,
    userId: 'miles@example.com',
    userName: 'Miles',
    isActive: true,
    roleIds: ['User'],
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AppUserService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('getAll() GETs /appUsers', () => {
    service.getAll().subscribe((users) => expect(users).toEqual(USERS));

    const req = http.expectOne(base);
    expect(req.request.method).toBe('GET');
    req.flush(USERS);
  });

  it('query() POSTs the filter to /appUsers/query', () => {
    service.query({ keyword: 'hel', isActive: true }).subscribe((users) => expect(users.length).toBe(1));

    const req = http.expectOne(`${base}/query`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ keyword: 'hel', isActive: true });
    req.flush([USERS[0]]);
  });

  it('getById() URL-encodes the e-mail key', () => {
    service.getById('a+b@example.com').subscribe();

    const req = http.expectOne(`${base}/a%2Bb%40example.com`);
    expect(req.request.method).toBe('GET');
    req.flush(USERS[0]);
  });

  it('create() POSTs the request body without any password field', () => {
    service.create(request).subscribe((created) => expect(created.userId).toBe('helen@example.com'));

    const req = http.expectOne(base);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(request);
    expect(Object.keys(req.request.body).some((k) => /password/i.test(k))).toBeFalse();
    req.flush(USERS[0]);
  });

  it('update() PUTs with the key in the body, not the URL', () => {
    service.update(request).subscribe();

    const req = http.expectOne(base);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body.userId).toBe('miles@example.com');
    req.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('delete() DELETEs /appUsers/{encoded id}', () => {
    service.delete('x/y@example.com').subscribe();

    const req = http.expectOne(`${base}/x%2Fy%40example.com`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('resetPassword() POSTs only the UserId to /Auth/reset-password', () => {
    service.resetPassword('x/y@example.com').subscribe();

    const req = http.expectOne(`${environment.apiBaseUrl}/Auth/reset-password`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ userId: 'x/y@example.com' });
    req.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('LookupService.appRoles() GETs /lookups/appRoles', () => {
    TestBed.inject(LookupService)
      .appRoles()
      .subscribe((roles) => expect(roles).toEqual(ROLES));

    const req = http.expectOne(`${environment.apiBaseUrl}/lookups/appRoles`);
    expect(req.request.method).toBe('GET');
    req.flush(ROLES);
  });
});
