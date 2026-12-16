import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { environment } from '@env/environment';
import { authInterceptor } from './auth.interceptor';
import { AUTH_PROFILE_KEY, AuthService, LOGIN_URL } from './auth.service';
import { signIn } from './testing';

@Component({ template: '' })
class Blank {}

describe('authInterceptor', () => {
  const api = `${environment.apiBaseUrl}/appRoles`;
  let http: HttpClient;
  let backend: HttpTestingController;
  let router: Router;

  beforeEach(() => sessionStorage.clear());
  afterEach(() => {
    backend.verify();
    sessionStorage.clear();
  });

  function setup(): void {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'login', component: Blank },
          { path: 'courses/:id', component: Blank },
        ]),
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  }

  it('attaches Authorization: Bearer <token> from session storage', () => {
    const { accessToken } = signIn();
    setup();

    http.get(api).subscribe();

    expect(backend.expectOne(api).request.headers.get('Authorization')).toBe(`Bearer ${accessToken}`);
  });

  it('reads the current token on each request (after login)', () => {
    setup();
    http.get(api).subscribe();
    expect(backend.expectOne(api).request.headers.has('Authorization')).toBeFalse();

    const { accessToken } = signIn();
    TestBed.inject(AuthService).login({ userId: 'u', password: 'p' }).subscribe();
    backend.expectOne(LOGIN_URL).flush(JSON.parse(sessionStorage.getItem(AUTH_PROFILE_KEY)!));

    http.get(api).subscribe();
    expect(backend.expectOne(api).request.headers.get('Authorization')).toBe(`Bearer ${accessToken}`);
  });

  it('sends no Authorization header when signed out', () => {
    setup();
    http.get(api).subscribe();
    expect(backend.expectOne(api).request.headers.has('Authorization')).toBeFalse();
  });

  it('never sends the token to other origins', () => {
    signIn();
    setup();
    http.get('https://example.com/data').subscribe();
    expect(backend.expectOne('https://example.com/data').request.headers.has('Authorization')).toBeFalse();
  });

  it('does not send a (possibly stale) token with the login call', () => {
    signIn();
    setup();
    http.post(LOGIN_URL, {}).subscribe();
    expect(backend.expectOne(LOGIN_URL).request.headers.has('Authorization')).toBeFalse();
  });

  it('on 401 clears session storage and redirects to /login with the return URL', async () => {
    signIn();
    sessionStorage.setItem('course-list-filters', '{}');
    setup();
    await router.navigateByUrl('/courses/7');
    const auth = TestBed.inject(AuthService);

    let failed = false;
    http.get(api).subscribe({ error: () => (failed = true) });
    backend.expectOne(api).flush(null, { status: 401, statusText: 'Unauthorized' });
    await new Promise((r) => setTimeout(r));

    expect(failed).toBeTrue();
    expect(sessionStorage.length).toBe(0);
    expect(auth.token()).toBeNull();
    expect(router.url).toBe('/login?returnUrl=%2Fcourses%2F7');
  });

  it('a 401 from the login call itself stays on the login page and keeps storage', async () => {
    setup();
    await router.navigateByUrl('/login');
    sessionStorage.setItem('keep', '1');
    const navigate = spyOn(router, 'navigate').and.callThrough();

    http.post(LOGIN_URL, {}).subscribe({ error: () => {} });
    backend.expectOne(LOGIN_URL).flush({}, { status: 401, statusText: 'Unauthorized' });

    expect(sessionStorage.getItem('keep')).toBe('1');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('other errors (403, 500) do not sign the user out', () => {
    const profile = signIn();
    setup();

    for (const status of [403, 500]) {
      http.get(api).subscribe({ error: () => {} });
      backend.expectOne(api).flush(null, { status, statusText: 'x' });
    }

    expect(JSON.parse(sessionStorage.getItem(AUTH_PROFILE_KEY)!)).toEqual(profile);
  });
});
