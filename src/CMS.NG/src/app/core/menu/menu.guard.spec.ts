import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';

import { routes } from '../../app.routes';
import { signIn } from '../auth/testing';
import { MyMenuGroup } from './menu.model';
import { MenuService } from './menu.service';
import { MY_MENU, MenuServiceStub } from './testing';

/** A `User`'s menu as the seed grants it: Home + Course groups, no Admin items. */
const USER_MENU: MyMenuGroup[] = [
  {
    menuGroupId: 'Home',
    labelZh: '首頁',
    labelEn: 'Home',
    icon: 'pi pi-home',
    items: [
      {
        menuItemId: 'FeaturedPromoItem',
        labelZh: '上稿作業',
        labelEn: 'FeaturedPromoItem',
        icon: 'pi pi-megaphone',
        route: '/featured-promo-items',
      },
    ],
  },
  {
    menuGroupId: 'Course',
    labelZh: '課程管理',
    labelEn: 'Course',
    icon: 'pi pi-book',
    items: [
      { menuItemId: 'Course', labelZh: '課程', labelEn: 'Course', icon: 'pi pi-book', route: '/courses' },
      { menuItemId: 'Partner', labelZh: '合作廠商', labelEn: 'Partner', icon: 'pi pi-briefcase', route: '/partners' },
    ],
  },
];

const NO_PERMISSION = '無權限 No permission';

/** Runs the real app routes with a stubbed MenuService, so the guards are tested where they are wired in. */
describe('menuGuard / landing (app routes)', () => {
  let router: Router;
  let menu: MenuServiceStub;
  let messages: MessageService;

  beforeEach(() => sessionStorage.clear());
  afterEach(() => sessionStorage.clear());

  function setup(tree: MyMenuGroup[], loaded = true): void {
    menu = new MenuServiceStub(tree);
    menu.loaded.set(loaded);
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(),
        provideHttpClientTesting(),
        MessageService,
        { provide: MenuService, useValue: menu },
      ],
    });
    router = TestBed.inject(Router);
    messages = TestBed.inject(MessageService);
    spyOn(messages, 'add');
  }

  function expectNoPermissionToast(): void {
    expect(messages.add).toHaveBeenCalledWith(
      jasmine.objectContaining({ severity: 'warn', summary: NO_PERMISSION }),
    );
  }

  it('redirects a User typing a path outside their menu to their landing page with a warning', async () => {
    signIn({ role: 'User' });
    setup(USER_MENU);

    await router.navigateByUrl('/app-users');

    expect(router.url).toBe('/featured-promo-items');
    expectNoPermissionToast();
  });

  it('also blocks the sub-paths of a route outside the menu', async () => {
    signIn({ role: 'User' });
    setup(USER_MENU);

    await router.navigateByUrl('/app-users/x/edit');

    expect(router.url).toBe('/featured-promo-items');
    expectNoPermissionToast();
  });

  for (const url of ['/courses', '/courses/new', '/courses/7', '/courses/7/edit', '/partners?q=a']) {
    it(`allows the granted path ${url}`, async () => {
      signIn({ role: 'User' });
      setup(USER_MENU);

      await router.navigateByUrl(url);

      expect(router.url).toBe(url);
      expect(messages.add).not.toHaveBeenCalled();
    });
  }

  it('does not treat a route that merely shares a prefix as granted', async () => {
    signIn({ role: 'User' });
    setup(USER_MENU);

    await router.navigateByUrl('/course-groups');

    expect(router.url).toBe('/featured-promo-items');
    expectNoPermissionToast();
  });

  it('always allows /profile, even with an empty menu', async () => {
    signIn({ role: 'User' });
    setup([]);

    await router.navigateByUrl('/profile');

    expect(router.url).toBe('/profile');
    expect(messages.add).not.toHaveBeenCalled();
  });

  it('lets Admin go everywhere, including routes the menu does not list (e.g. inactive items)', async () => {
    signIn({ role: ['Admin'] });
    setup(MY_MENU);

    await router.navigateByUrl('/publish-statuses/x/edit');

    expect(router.url).toBe('/publish-statuses/x/edit');
    expect(messages.add).not.toHaveBeenCalled();
  });

  it('waits for the menu to load before judging (a refresh on a granted page stays there)', async () => {
    signIn({ role: 'User' });
    setup([], false);

    const navigation = router.navigateByUrl('/courses/7');
    await Promise.resolve();
    menu.tree.set(USER_MENU);
    menu.loaded.set(true);
    await navigation;

    expect(router.url).toBe('/courses/7');
    expect(messages.add).not.toHaveBeenCalled();
  });

  describe('landing (the root)', () => {
    it('lands on the first item of the first group', async () => {
      signIn({ role: 'User' });
      setup([USER_MENU[1], USER_MENU[0]]);

      await router.navigateByUrl('/');

      expect(router.url).toBe('/courses');
    });

    it('lands Admin on the first item of their menu too', async () => {
      signIn({ role: ['Admin'] });
      setup([MY_MENU[1]]);

      await router.navigateByUrl('/');

      expect(router.url).toBe('/app-users');
    });

    it('lands on /profile when the menu is empty', async () => {
      signIn({ role: 'User' });
      setup([]);

      await router.navigateByUrl('/');

      expect(router.url).toBe('/profile');
      expect(messages.add).not.toHaveBeenCalled();
    });

    it('waits for the menu to load', async () => {
      signIn({ role: 'User' });
      setup([], false);

      const navigation = router.navigateByUrl('/');
      await Promise.resolve();
      menu.tree.set(USER_MENU);
      menu.loaded.set(true);
      await navigation;

      expect(router.url).toBe('/featured-promo-items');
    });

    it('sends an unknown path to the landing page', async () => {
      signIn({ role: 'User' });
      setup(USER_MENU);

      await router.navigateByUrl('/no-such-page');

      expect(router.url).toBe('/featured-promo-items');
    });
  });
});
