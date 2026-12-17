import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';

import { App } from './app';
import { AUTH_PROFILE_KEY, PROFILE_URL } from './core/auth/auth.service';
import { Profile } from './core/auth/profile/profile';
import { signIn } from './core/auth/testing';
import { MyMenuGroup } from './core/menu/menu.model';
import { MenuService } from './core/menu/menu.service';
import { MY_MENU, MenuServiceStub } from './core/menu/testing';

@Component({ template: '' })
class Blank {}

describe('App', () => {
  afterEach(() => sessionStorage.clear());

  /** What the stubbed MenuService holds; a test may replace it before createAt. */
  let menuTree: MyMenuGroup[];
  const menu = () => TestBed.inject(MenuService) as unknown as MenuServiceStub;

  // Signed in as an Admin; a test can call signIn again before createAt to be someone else.
  beforeEach(async () => {
    sessionStorage.clear();
    signIn({ role: ['Admin', 'User'] });
    menuTree = MY_MENU;
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([
          { path: 'app-roles', component: Blank },
          { path: 'app-roles/new', component: Blank },
          { path: 'app-roles/:id', component: Blank },
          { path: 'app-roles/:id/edit', component: Blank },
          { path: 'featured-promo-items', component: Blank },
          { path: 'profile', component: Profile },
          { path: 'login', component: Blank },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoopAnimations(),
        providePrimeNG(),
        MessageService,
        ConfirmationService,
        { provide: MenuService, useFactory: () => new MenuServiceStub(menuTree) },
      ],
    }).compileComponents();
  });

  async function createAt(url: string) {
    const fixture = TestBed.createComponent(App);
    await TestBed.inject(Router).navigateByUrl(url);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  function crumbs(el: HTMLElement): string[] {
    return Array.from(el.querySelectorAll('.layout-breadcrumb a:not(.crumb-home), .layout-breadcrumb span')).map(
      (n) => n.textContent!.trim(),
    );
  }

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });

  function section(el: HTMLElement, en: string): HTMLElement {
    return Array.from(el.querySelectorAll<HTMLElement>('.menu-section')).find(
      (s) => s.querySelector('.menu-section-title .en')?.textContent === en,
    )!;
  }

  it('renders the Home section first, with the FeaturedPromoItem entry', async () => {
    const { el } = await createAt('/app-roles');

    expect(el.querySelector('.menu-section-title')?.textContent).toContain('首頁');
    expect(el.querySelector('.menu-section-title .en')?.textContent).toBe('Home');
    const links = Array.from(section(el, 'Home').querySelectorAll<HTMLAnchorElement>('a.menu-item'));
    expect(links.length).toBe(1);
    expect(links[0].textContent).toContain('上稿作業 FeaturedPromoItem');
    expect(links[0].getAttribute('href')).toBe('/featured-promo-items');
  });

  it('builds the breadcrumb for the FeaturedPromoItem page', async () => {
    expect(crumbs((await createAt('/featured-promo-items')).el)).toEqual([
      '首頁 Home',
      '上稿作業 FeaturedPromoItem',
    ]);
  });

  it('renders the Admin section with the AppUser and AppRole entries', async () => {
    const { el } = await createAt('/app-roles');

    const admin = section(el, 'Admin');
    expect(admin.querySelector('.menu-section-title')?.textContent).toContain('系統管理');
    const links = Array.from(admin.querySelectorAll<HTMLAnchorElement>('a.menu-item'));
    expect(links[0].textContent).toContain('使用者 AppUser');
    expect(links[0].getAttribute('href')).toBe('/app-users');
    const link = el.querySelector<HTMLAnchorElement>('a.menu-item[href="/app-roles"]');
    expect(link?.textContent).toContain('角色 AppRole');
    expect(link?.getAttribute('href')).toBe('/app-roles');
  });

  it('highlights the active menu item', async () => {
    const { el } = await createAt('/app-roles/Admin/edit');

    expect(el.querySelector('a.menu-item[href="/app-roles"]')?.classList).toContain('active-route');
    expect(el.querySelector('a.menu-item[href="/app-users"]')?.classList).not.toContain('active-route');
  });

  it('builds the breadcrumb from the nav tree and sub-page', async () => {
    expect(crumbs((await createAt('/app-roles')).el)).toEqual(['系統管理 Admin', '角色 AppRole']);
    expect(crumbs((await createAt('/app-roles/new')).el)).toEqual([
      '系統管理 Admin',
      '角色 AppRole',
      '新增',
    ]);
    expect(crumbs((await createAt('/app-roles/Sales%20Team')).el)).toEqual([
      '系統管理 Admin',
      '角色 AppRole',
      '檢視 Sales Team',
    ]);
    expect(crumbs((await createAt('/app-roles/Admin/edit')).el)).toEqual([
      '系統管理 Admin',
      '角色 AppRole',
      '編輯 Admin',
    ]);
  });

  it('menu button hides the static sidebar on desktop', async () => {
    spyOnProperty(window, 'innerWidth').and.returnValue(1400);
    const { fixture, el } = await createAt('/app-roles');
    const wrapper = el.querySelector('.layout-wrapper')!;

    el.querySelector<HTMLButtonElement>('.menu-button')!.click();
    fixture.detectChanges();
    expect(wrapper.classList).toContain('layout-menu-inactive');

    el.querySelector<HTMLButtonElement>('.menu-button')!.click();
    fixture.detectChanges();
    expect(wrapper.classList).not.toContain('layout-menu-inactive');
  });

  it('menu button opens an overlay on mobile; the mask closes it', async () => {
    spyOnProperty(window, 'innerWidth').and.returnValue(600);
    const { fixture, el } = await createAt('/app-roles');
    const wrapper = el.querySelector('.layout-wrapper')!;

    el.querySelector<HTMLButtonElement>('.menu-button')!.click();
    fixture.detectChanges();
    expect(wrapper.classList).toContain('layout-mobile-active');
    expect(wrapper.classList).not.toContain('layout-menu-inactive');

    el.querySelector<HTMLElement>('.layout-mask')!.click();
    fixture.detectChanges();
    expect(wrapper.classList).not.toContain('layout-mobile-active');
  });

  // ---- auth: user name, logout, role-based menu ----

  it('shows the signed-in UserName in the header', async () => {
    signIn({ name: '王小明', role: 'User' });
    const { el } = await createAt('/featured-promo-items');

    expect(el.querySelector('.layout-topbar app-user-menu .user-name')?.textContent).toContain('王小明');
  });

  it('Logout clears session storage and goes to /login', async () => {
    sessionStorage.setItem('course-list-filters', '{}');
    const { fixture, el } = await createAt('/app-roles');
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.callThrough();

    el.querySelector<HTMLButtonElement>('.logout-button')!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(sessionStorage.length).toBe(0);
    expect(navigate).toHaveBeenCalledWith(['/login']);
    expect(el.querySelector('.layout-topbar')).toBeNull();
  });

  // ---- menu from MenuService (the API filters by role; the shell renders what it gets) ----

  it('renders exactly the groups and items MenuService holds, in its order', async () => {
    const { el } = await createAt('/featured-promo-items');

    const titles = Array.from(el.querySelectorAll('.menu-section-title .en')).map((n) => n.textContent);
    expect(titles).toEqual(['Home', 'Admin']);
    const links = Array.from(el.querySelectorAll<HTMLAnchorElement>('a.menu-item')).map((a) => [
      a.textContent!.trim(),
      a.getAttribute('href'),
    ]);
    expect(links).toEqual([
      ['上稿作業 FeaturedPromoItem', '/featured-promo-items'],
      ['使用者 AppUser', '/app-users'],
      ['角色 AppRole', '/app-roles'],
    ]);
    expect(el.querySelector('a.menu-item[href="/app-roles"] i')?.className).toContain('pi-id-card');
  });

  it('follows MenuService when the tree changes (e.g. after reload)', async () => {
    const { fixture, el } = await createAt('/featured-promo-items');

    menu().tree.set([MY_MENU[0]]);
    fixture.detectChanges();

    expect(section(el, 'Admin')).toBeUndefined();
    expect(el.querySelector('a.menu-item[href="/app-users"]')).toBeNull();
    expect(section(el, 'Home')).toBeTruthy();
  });

  it('renders an empty sidebar and no menu breadcrumb when the menu is empty (e.g. the fetch failed)', async () => {
    menuTree = [];
    const { el } = await createAt('/app-roles');

    expect(el.querySelector('.layout-sidebar')).not.toBeNull();
    expect(el.querySelectorAll('.menu-section').length).toBe(0);
    expect(crumbs(el)).toEqual([]);
  });

  it('a signed-in User sees no Admin group when the API returns none, whatever the token says', async () => {
    signIn({ role: 'User' });
    menuTree = [MY_MENU[0]];
    const { el } = await createAt('/featured-promo-items');

    expect(section(el, 'Admin')).toBeUndefined();
    expect(section(el, 'Home')).toBeTruthy();
  });

  // ---- My Profile ----

  it('the topbar UserName links to My Profile', async () => {
    const { el } = await createAt('/featured-promo-items');

    const link = el.querySelector<HTMLAnchorElement>('.layout-topbar app-user-menu a.profile-link')!;
    expect(link.getAttribute('href')).toBe('/profile');
    expect(link.getAttribute('aria-label')).toBe('我的資料 My Profile');
    expect(link.textContent).toContain('Admin User');
  });

  it('builds the breadcrumb for My Profile', async () => {
    expect(crumbs((await createAt('/profile')).el)).toEqual(['我的資料 My Profile']);
  });

  it('saving on My Profile updates the UserName in the shell and session storage', async () => {
    const { fixture, el } = await createAt('/profile');
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(PROFILE_URL).flush({ userId: 'admin@example.com', userName: 'Admin User', roleIds: ['Admin'] });
    fixture.detectChanges();

    const input = el.querySelector<HTMLInputElement>('#userName')!;
    input.value = '新名字';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    el.querySelector<HTMLFormElement>('app-profile form')!.dispatchEvent(new Event('submit'));
    http.expectOne({ method: 'PUT', url: PROFILE_URL }).flush({
      userId: 'admin@example.com',
      userName: '新名字',
      roleIds: ['Admin'],
    });
    fixture.detectChanges();

    expect(el.querySelector('.layout-topbar .user-name')?.textContent).toContain('新名字');
    expect(JSON.parse(sessionStorage.getItem(AUTH_PROFILE_KEY)!).userName).toBe('新名字');
    http.verify();
  });

  it('renders the Login page without the shell', async () => {
    const { el } = await createAt('/login');

    expect(el.querySelector('.layout-topbar')).toBeNull();
    expect(el.querySelector('.layout-sidebar')).toBeNull();
  });

  it('renders no shell when signed out', async () => {
    sessionStorage.clear();
    const { el } = await createAt('/featured-promo-items');

    expect(el.querySelector('.layout-topbar')).toBeNull();
  });

  it('renders no sidebar or topbar menu for a restricted (default-password) session', async () => {
    signIn({ role: 'User', 'pwd_change': '1' });
    const { el } = await createAt('/featured-promo-items');

    expect(el.querySelector('.layout-topbar')).toBeNull();
    expect(el.querySelector('.layout-sidebar')).toBeNull();
  });
});
