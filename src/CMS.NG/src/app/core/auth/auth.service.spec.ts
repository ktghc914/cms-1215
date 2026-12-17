import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import {
  AUTH_PROFILE_KEY,
  AuthService,
  CHANGE_PASSWORD_URL,
  LOGIN_URL,
  PROFILE_URL,
  isTokenExpired,
  rolesFromToken,
} from './auth.service';
import { makeProfile, makeToken, signIn } from './testing';

describe('AuthService', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });
  afterEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  function setup(): AuthService {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
    return TestBed.inject(AuthService);
  }

  it('login posts { userId, password } and stores the profile in SESSION storage only', () => {
    const service = setup();
    const profile = makeProfile({ role: ['Admin', 'User'] });

    let result: unknown;
    service.login({ userId: 'admin@example.com', password: 'secret' }).subscribe((p) => (result = p));
    const req = http.expectOne(LOGIN_URL);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ userId: 'admin@example.com', password: 'secret' });
    req.flush(profile);

    expect(result).toEqual(profile);
    expect(JSON.parse(sessionStorage.getItem(AUTH_PROFILE_KEY)!)).toEqual(profile);
    expect(localStorage.length).toBe(0);
    expect(service.token()).toBe(profile.accessToken);
    expect(service.userName()).toBe('Admin User');
    expect(service.isAdmin()).toBeTrue();
    http.verify();
  });

  it('stores only userId, userName and accessToken', () => {
    const service = setup();
    service.login({ userId: 'u', password: 'p' }).subscribe();
    http.expectOne(LOGIN_URL).flush({ ...makeProfile(), extra: 'x' });

    expect(Object.keys(JSON.parse(sessionStorage.getItem(AUTH_PROFILE_KEY)!)).sort()).toEqual([
      'accessToken',
      'userId',
      'userName',
    ]);
  });

  it('a failed login stores nothing', () => {
    const service = setup();
    service.login({ userId: 'u', password: 'bad' }).subscribe({ error: () => {} });
    http.expectOne(LOGIN_URL).flush({ title: 'Invalid credentials.' }, { status: 401, statusText: 'Unauthorized' });

    expect(sessionStorage.getItem(AUTH_PROFILE_KEY)).toBeNull();
    expect(service.token()).toBeNull();
  });

  it('restores the profile from session storage', () => {
    const profile = signIn({ role: 'Admin' });
    const service = setup();

    expect(service.profile()).toEqual(profile);
    expect(service.isAuthenticated()).toBeTrue();
  });

  it('ignores a corrupt stored profile', () => {
    sessionStorage.setItem(AUTH_PROFILE_KEY, '{not json');
    expect(setup().token()).toBeNull();
  });

  it('reads roles from the token: one role, several roles, none', () => {
    expect(rolesFromToken(makeToken({ role: 'Admin' }))).toEqual(['Admin']);
    expect(rolesFromToken(makeToken({ role: ['User', 'Admin'] }))).toEqual(['User', 'Admin']);
    expect(rolesFromToken(makeToken())).toEqual([]);
    expect(rolesFromToken('garbage')).toEqual([]);
  });

  it('decodes non-ASCII claims (UTF-8 payload)', () => {
    expect(rolesFromToken(makeToken({ role: '管理員' }))).toEqual(['管理員']);
  });

  it('isAdmin is false without the Admin role (exact, case-sensitive)', () => {
    signIn({ role: ['User', 'admin', 'Administrator'] });
    expect(setup().isAdmin()).toBeFalse();
  });

  it('treats an expired token as signed out', () => {
    const past = Math.floor(Date.now() / 1000) - 60;
    expect(isTokenExpired(makeToken({ exp: past }))).toBeTrue();
    expect(isTokenExpired(makeToken())).toBeFalse();

    signIn({ exp: past });
    expect(setup().isAuthenticated()).toBeFalse();
  });

  it('logout clears session storage and goes to /login', () => {
    signIn();
    sessionStorage.setItem('course-list-filters', '{}');
    const service = setup();
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);

    service.logout();

    expect(sessionStorage.length).toBe(0);
    expect(service.profile()).toBeNull();
    expect(service.roles()).toEqual([]);
    expect(navigate).toHaveBeenCalledWith(['/login']);
  });

  // ---- My Profile ----

  it('getProfile GETs /Auth/profile', () => {
    signIn();
    const service = setup();
    let result: unknown;

    service.getProfile().subscribe((p) => (result = p));
    const req = http.expectOne(PROFILE_URL);
    expect(req.request.method).toBe('GET');
    req.flush({ userId: 'admin@example.com', userName: 'Admin User', roleIds: ['Admin'] });

    expect(result).toEqual({ userId: 'admin@example.com', userName: 'Admin User', roleIds: ['Admin'] });
    http.verify();
  });

  it('updateUserName PUTs only { userName } and updates the stored profile, keeping the token', () => {
    const before = signIn({ role: 'Admin' });
    const service = setup();

    service.updateUserName('Renamed').subscribe();
    const req = http.expectOne(PROFILE_URL);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ userName: 'Renamed' });
    req.flush({ userId: before.userId, userName: 'Renamed', roleIds: ['Admin'] });

    expect(service.userName()).toBe('Renamed');
    expect(JSON.parse(sessionStorage.getItem(AUTH_PROFILE_KEY)!)).toEqual({ ...before, userName: 'Renamed' });
    expect(service.token()).toBe(before.accessToken);
    expect(service.isAdmin()).toBeTrue();
    http.verify();
  });

  it('a failed updateUserName leaves the stored profile alone', () => {
    const before = signIn();
    const service = setup();

    service.updateUserName('Renamed').subscribe({ error: () => {} });
    http.expectOne(PROFILE_URL).flush({ title: 'x' }, { status: 400, statusText: 'Bad Request' });

    expect(service.userName()).toBe('Admin User');
    expect(JSON.parse(sessionStorage.getItem(AUTH_PROFILE_KEY)!)).toEqual(before);
  });

  it('changePassword POSTs the three fields and swaps the session to the returned token', () => {
    signIn({ 'pwd_change': '1' });
    const service = setup();
    const body = { currentPassword: 'P@ssw0rd!', newPassword: 'N3wPassw0rd', confirmNewPassword: 'N3wPassw0rd' };
    const full = makeToken({ role: 'Admin', name: 'Renamed' });
    expect(service.mustChangePassword()).toBeTrue();

    service.changePassword(body).subscribe();
    const req = http.expectOne(CHANGE_PASSWORD_URL);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(body);
    req.flush({ userId: 'admin@example.com', userName: 'Renamed', accessToken: full });

    expect(JSON.parse(sessionStorage.getItem(AUTH_PROFILE_KEY)!)).toEqual({
      userId: 'admin@example.com',
      userName: 'Renamed',
      accessToken: full,
    });
    expect(service.token()).toBe(full);
    expect(service.userName()).toBe('Renamed');
    expect(service.mustChangePassword()).toBeFalse();
    expect(service.isAdmin()).toBeTrue();
    http.verify();
  });

  it('a failed changePassword keeps the session', () => {
    const before = signIn();
    const service = setup();
    service.changePassword({ currentPassword: 'a', newPassword: 'b', confirmNewPassword: 'b' }).subscribe({ error: () => {} });
    http.expectOne(CHANGE_PASSWORD_URL).flush({}, { status: 400, statusText: 'Bad Request' });
    expect(JSON.parse(sessionStorage.getItem(AUTH_PROFILE_KEY)!)).toEqual(before);
    http.verify();
  });

  it('mustChangePassword follows the pwd_change claim, also after a reload, and after login', () => {
    signIn({ 'pwd_change': '1' });
    expect(setup().mustChangePassword()).toBeTrue();
  });

  it('a normal token is not restricted', () => {
    signIn();
    expect(setup().mustChangePassword()).toBeFalse();
  });

  it('login with a restricted token (mustChangePassword: true) is restricted', () => {
    const service = setup();
    service.login({ userId: 'u', password: 'p' }).subscribe();
    http.expectOne(LOGIN_URL).flush({ ...makeProfile({ 'pwd_change': '1' }), mustChangePassword: true });
    expect(service.mustChangePassword()).toBeTrue();
    http.verify();
  });
});
