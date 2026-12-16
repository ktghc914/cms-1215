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
});
