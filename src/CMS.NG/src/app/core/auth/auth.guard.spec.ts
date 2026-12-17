import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';

import { routes } from '../../app.routes';
import { MyMenuGroup } from '../menu/menu.model';
import { provideMenuStub } from '../menu/testing';
import { AUTH_PROFILE_KEY, AuthService } from './auth.service';
import { signIn } from './testing';

/** A menu that grants the pages these specs open (menuGuard runs next to authGuard; see menu.guard.spec.ts). */
const MENU: MyMenuGroup[] = [
  {
    menuGroupId: 'Course',
    labelZh: '課程管理',
    labelEn: 'Course',
    icon: null,
    items: [
      { menuItemId: 'Course', labelZh: '課程', labelEn: 'Course', icon: null, route: '/courses' },
      { menuItemId: 'Partner', labelZh: '合作廠商', labelEn: 'Partner', icon: null, route: '/partners' },
    ],
  },
];

/** Runs the real app routes so the guard is tested where it is wired in. */
describe('authGuard (app routes)', () => {
  let router: Router;

  beforeEach(() => sessionStorage.clear());
  afterEach(() => sessionStorage.clear());

  function setup(): void {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(),
        provideHttpClientTesting(),
        MessageService,
        provideMenuStub(MENU),
      ],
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

  describe('restricted (default-password) session', () => {
    const restricted = { 'pwd_change': '1' };

    it('sends any other route to the forced page', async () => {
      signIn(restricted);
      setup();

      await router.navigateByUrl('/courses');
      expect(router.url).toBe('/change-password-required');

      await router.navigateByUrl('/');
      expect(router.url).toBe('/change-password-required');

      await router.navigateByUrl('/profile');
      expect(router.url).toBe('/change-password-required');
    });

    it('keeps a reload (session restored from storage) on the forced page', async () => {
      signIn(restricted);
      setup();
      await router.navigateByUrl('/change-password-required');
      expect(router.url).toBe('/change-password-required');
    });

    it('an expired restricted token goes to /login', async () => {
      signIn({ ...restricted, exp: Math.floor(Date.now() / 1000) - 60 });
      setup();
      await router.navigateByUrl('/change-password-required');
      expect(router.url).toBe('/login');
      expect(sessionStorage.getItem(AUTH_PROFILE_KEY)).toBeNull();
    });

    it('signed out goes to /login from the forced page', async () => {
      setup();
      await router.navigateByUrl('/change-password-required');
      expect(router.url).toBe('/login');
    });

    it('a normal session cannot open the forced page', async () => {
      signIn({ role: 'Admin' });
      setup();
      await router.navigateByUrl('/change-password-required');
      expect(router.url).not.toBe('/change-password-required');
    });
  });
});
