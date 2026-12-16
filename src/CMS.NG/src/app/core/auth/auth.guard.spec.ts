import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { routes } from '../../app.routes';
import { AUTH_PROFILE_KEY, AuthService } from './auth.service';
import { signIn } from './testing';

/** Runs the real app routes so the guard is tested where it is wired in. */
describe('authGuard (app routes)', () => {
  let router: Router;

  beforeEach(() => sessionStorage.clear());
  afterEach(() => sessionStorage.clear());

  function setup(): void {
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    });
    router = TestBed.inject(Router);
  }

  it('redirects to /login with the requested URL when there is no token', async () => {
    setup();

    await router.navigateByUrl('/courses/7/edit');

    expect(router.url).toBe('/login?returnUrl=%2Fcourses%2F7%2Fedit');
  });

  it('redirects the root to /login without a returnUrl', async () => {
    setup();
    await router.navigateByUrl('/');
    expect(router.url).toBe('/login');
  });

  it('keeps the Login page public', async () => {
    setup();
    await router.navigateByUrl('/login');
    expect(router.url).toBe('/login');
  });

  it('lets a signed-in user through', async () => {
    signIn({ role: 'User' });
    setup();

    await router.navigateByUrl('/courses');

    expect(router.url).toBe('/courses');
  });

  it('treats an expired token as no token and clears it', async () => {
    signIn({ exp: Math.floor(Date.now() / 1000) - 60 });
    setup();

    await router.navigateByUrl('/courses');

    expect(router.url).toBe('/login?returnUrl=%2Fcourses');
    expect(sessionStorage.getItem(AUTH_PROFILE_KEY)).toBeNull();
  });

  it('re-checks on in-app navigation (child routes)', async () => {
    signIn();
    setup();
    await router.navigateByUrl('/courses');

    // Signed out elsewhere in the app (e.g. a 401 on another request).
    TestBed.inject(AuthService).clearSession();
    await router.navigateByUrl('/partners');

    expect(router.url).toBe('/login?returnUrl=%2Fpartners');
  });

  it('sends admins to AppRole from the root', async () => {
    signIn({ role: ['Admin'] });
    setup();
    await router.navigateByUrl('/');
    expect(router.url).toBe('/app-roles');
  });

  it('sends non-admins to the Home page from the root', async () => {
    signIn({ role: ['User'] });
    setup();
    await router.navigateByUrl('/');
    expect(router.url).toBe('/featured-promo-items');
  });
});
