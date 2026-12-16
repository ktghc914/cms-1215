import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';
import { Confirmation, ConfirmationService, MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { of, throwError } from 'rxjs';

import { LookupService } from '../../../core/lookup.service';
import { MenuService } from '../../../core/menu/menu.service';
import { MenuServiceStub, provideMenuStub } from '../../../core/menu/testing';
import { MenuItemService } from '../menu-item.service';
import { MENU_GROUPS, MENU_ITEMS } from '../testing';
import { FILTERS_KEY, MenuItemList } from './menu-item-list';

describe('MenuItemList', () => {
  let fixture: ComponentFixture<MenuItemList>;
  let component: MenuItemList;
  let service: jasmine.SpyObj<MenuItemService>;
  let confirmation: ConfirmationService;
  let messages: MessageService;
  let menu: MenuServiceStub;

  function create(params: Record<string, string> = {}): HTMLElement {
    fixture = TestBed.createComponent(MenuItemList);
    component = fixture.componentInstance;
    for (const [k, v] of Object.entries(params)) fixture.componentRef.setInput(k, v);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function rows(): HTMLTableRowElement[] {
    return Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLTableRowElement>('tbody tr'),
    );
  }

  function acceptConfirm(): jasmine.Spy {
    return spyOn(confirmation, 'confirm').and.callFake((c: Confirmation) => {
      c.accept?.();
      return confirmation;
    });
  }

  beforeEach(async () => {
    sessionStorage.clear();
    service = jasmine.createSpyObj<MenuItemService>('MenuItemService', ['query', 'delete']);
    service.query.and.callFake(() => of(structuredClone(MENU_ITEMS)));
    service.delete.and.returnValue(of(undefined));

    await TestBed.configureTestingModule({
      imports: [MenuItemList],
      providers: [
        provideMenuStub(),
        provideRouter([]),
        provideNoopAnimations(),
        providePrimeNG(),
        MessageService,
        ConfirmationService,
        { provide: MenuItemService, useValue: service },
        { provide: LookupService, useValue: { menuGroups: () => of(MENU_GROUPS) } },
      ],
    }).compileComponents();

    confirmation = TestBed.inject(ConfirmationService);
    messages = TestBed.inject(MessageService);
    menu = TestBed.inject(MenuService) as unknown as MenuServiceStub;
  });

  afterEach(() => sessionStorage.clear());

  it('presets the group filter from the menuGroupId query param, replacing saved filters', () => {
    sessionStorage.setItem(FILTERS_KEY, JSON.stringify({ keyword: 'old', isActive: true }));

    create({ menuGroupId: 'Admin' });

    expect(service.query.calls.mostRecent().args[0]).toEqual({
      keyword: null,
      menuGroupId: 'Admin',
      isActive: null,
    });
    expect(JSON.parse(sessionStorage.getItem(FILTERS_KEY)!).menuGroupId).toBe('Admin');
  });

  it('loads items and renders group, route, icon and status per row', () => {
    create();

    expect(service.query).toHaveBeenCalledTimes(1);
    expect(rows().length).toBe(2);
    const first = rows()[0];
    expect(first.textContent).toContain('首頁 Home');
    expect(first.textContent).toContain('上稿作業 FeaturedPromoItem');
    expect(first.textContent).toContain('/featured-promo-items');
    expect(first.querySelector('i.pi.pi-megaphone')).not.toBeNull();
    expect(first.textContent).toContain('啟用');
    expect(rows()[1].textContent).toContain('停用');
  });

  it('offers the menu groups as filter options labelled 中文 English', () => {
    create();

    expect(component.groupOptions).toEqual([
      { value: 'Home', label: '首頁 Home' },
      { value: 'Admin', label: '系統管理 Admin' },
    ]);
  });

  it('filters by group: sends menuGroupId and remembers it for the session', () => {
    create();
    component.filters.menuGroupId = 'Admin';

    component.search();

    expect(service.query).toHaveBeenCalledWith(jasmine.objectContaining({ menuGroupId: 'Admin' }));
    expect(JSON.parse(sessionStorage.getItem(FILTERS_KEY)!).menuGroupId).toBe('Admin');
    expect(component.activeFilterCount).toBe(1);
  });

  it('restores the group filter from session storage', () => {
    sessionStorage.setItem(FILTERS_KEY, JSON.stringify({ menuGroupId: 'Home' }));

    create();

    expect(service.query).toHaveBeenCalledWith(jasmine.objectContaining({ menuGroupId: 'Home' }));
  });

  it('clearFilters() resets the filters and re-queries', () => {
    create();
    component.filters.menuGroupId = 'Admin';

    component.clearFilters();

    expect(component.activeFilterCount).toBe(0);
    expect(service.query).toHaveBeenCalledTimes(2);
  });

  it('add() navigates to the new form', () => {
    create();
    const router = TestBed.inject(Router);
    spyOn(router, 'navigate');

    component.add();

    expect(router.navigate).toHaveBeenCalledWith(['/menu-items', 'new']);
  });

  it('deletes after confirming, re-queries and reloads the sidebar menu', () => {
    create();
    acceptConfirm();

    component.confirmDelete(MENU_ITEMS[1]);

    expect(service.delete).toHaveBeenCalledWith('AppUser');
    expect(service.query).toHaveBeenCalledTimes(2);
    expect(menu.reloadCalls).toBe(1);
  });

  it('warns in the confirmation when the item still has grants', () => {
    create();
    const spy = spyOn(confirmation, 'confirm').and.returnValue(confirmation);

    component.confirmDelete(MENU_ITEMS[0]);

    expect(spy.calls.mostRecent().args[0].message).toContain('1 筆角色授權');
    expect(service.delete).not.toHaveBeenCalled();
  });

  it('shows the API 409 message and does not reload the menu when delete fails', () => {
    service.delete.and.returnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { title: '選單項目 FeaturedPromoItem 仍有 1 筆角色授權，請先移除授權再刪除。' },
          }),
      ),
    );
    create();
    acceptConfirm();
    spyOn(messages, 'add');

    component.confirmDelete(MENU_ITEMS[0]);

    expect(messages.add).toHaveBeenCalledWith(
      jasmine.objectContaining({ severity: 'error', detail: jasmine.stringContaining('1 筆角色授權') }),
    );
    expect(menu.reloadCalls).toBe(0);
  });
});
