import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { By } from '@angular/platform-browser';
import { Router, RouterLink, provideRouter } from '@angular/router';
import { Confirmation, ConfirmationService, MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { of, throwError } from 'rxjs';

import { MenuService } from '../../../core/menu/menu.service';
import { MenuServiceStub, provideMenuStub } from '../../../core/menu/testing';
import { MenuGroupService } from '../menu-group.service';
import { GROUPS } from '../testing';
import { FILTERS_KEY, MenuGroupList, PAGE_KEY, SORT_KEY } from './menu-group-list';

describe('MenuGroupList', () => {
  let fixture: ComponentFixture<MenuGroupList>;
  let component: MenuGroupList;
  let service: jasmine.SpyObj<MenuGroupService>;
  let confirmation: ConfirmationService;
  let messages: MessageService;
  let menu: MenuServiceStub;

  function create(): HTMLElement {
    fixture = TestBed.createComponent(MenuGroupList);
    component = fixture.componentInstance;
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function rows(): HTMLTableRowElement[] {
    return Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLTableRowElement>('tbody tr'),
    );
  }

  function confirmAll(): jasmine.Spy {
    return spyOn(confirmation, 'confirm').and.callFake((c: Confirmation) => {
      c.accept?.();
      return confirmation;
    });
  }

  beforeEach(async () => {
    sessionStorage.clear();
    service = jasmine.createSpyObj<MenuGroupService>('MenuGroupService', ['query', 'delete']);
    service.query.and.callFake(() => of(structuredClone(GROUPS)));
    service.delete.and.returnValue(of(undefined));

    await TestBed.configureTestingModule({
      imports: [MenuGroupList],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        providePrimeNG(),
        provideMenuStub(),
        MessageService,
        ConfirmationService,
        { provide: MenuGroupService, useValue: service },
      ],
    }).compileComponents();

    confirmation = TestBed.inject(ConfirmationService);
    messages = TestBed.inject(MessageService);
    menu = TestBed.inject(MenuService) as unknown as MenuServiceStub;
  });

  afterEach(() => sessionStorage.clear());

  it('loads groups on init and renders a row per group', () => {
    create();

    expect(service.query).toHaveBeenCalledTimes(1);
    expect(rows().length).toBe(2);
    expect(rows()[0].textContent).toContain('Home');
    expect(rows()[0].textContent).toContain('首頁');
  });

  it('shows the icon preview, item count and active state', () => {
    create();

    expect(rows()[0].querySelector('i.pi.pi-home')).not.toBeNull();
    expect(rows()[0].querySelector('[data-testid=itemCount]')?.textContent?.trim()).toBe('1');
    expect(rows()[0].textContent).toContain('啟用');
    expect(rows()[1].textContent).toContain('停用');
  });

  it('links the item count to the MenuItem list filtered by the group', () => {
    create();

    const link = fixture.debugElement
      .queryAll(By.directive(RouterLink))
      .find((de) => de.nativeElement.getAttribute('data-testid') === 'itemCount');
    expect(link?.nativeElement.textContent.trim()).toBe('1');
    expect(link?.injector.get(RouterLink).urlTree?.toString()).toBe('/menu-items?menuGroupId=Home');
  });

  it('renders the page report and default 20 rows per page', () => {
    const el = create();

    expect(el.textContent).toContain('1–2 筆，共 2 筆');
    expect(component.page.rows).toBe(20);
  });

  it('search() sends filters, saves them to session storage and resets to page 1', () => {
    create();
    component.page = { first: 20, rows: 20 };
    component.filters = { keyword: 'hom', isActive: true };

    component.search();

    expect(service.query).toHaveBeenCalledWith({ keyword: 'hom', isActive: true });
    expect(JSON.parse(sessionStorage.getItem(FILTERS_KEY)!).keyword).toBe('hom');
    expect(component.page.first).toBe(0);
    expect(component.activeFilterCount).toBe(2);
  });

  it('restores filters, sort and page from session storage', () => {
    sessionStorage.setItem(FILTERS_KEY, JSON.stringify({ keyword: 'rep' }));
    sessionStorage.setItem(SORT_KEY, JSON.stringify({ field: 'labelZh', order: -1 }));
    sessionStorage.setItem(PAGE_KEY, JSON.stringify({ first: 0, rows: 50 }));

    create();

    expect(service.query).toHaveBeenCalledWith(jasmine.objectContaining({ keyword: 'rep' }));
    expect(component.sort).toEqual({ field: 'labelZh', order: -1 });
    expect(component.page.rows).toBe(50);
  });

  it('defaults to sort order', () => {
    create();

    expect(component.sort).toEqual({ field: 'sortOrder', order: 1 });
  });

  it('clearFilters() resets filters and re-queries', () => {
    create();
    component.filters.keyword = 'x';

    component.clearFilters();

    expect(component.filters.keyword).toBeNull();
    expect(component.activeFilterCount).toBe(0);
    expect(service.query).toHaveBeenCalledTimes(2);
  });

  it('add() navigates to the new form', () => {
    create();
    const router = TestBed.inject(Router);
    spyOn(router, 'navigate');

    component.add();

    expect(router.navigate).toHaveBeenCalledWith(['/menu-groups', 'new']);
  });

  it('deletes after the user confirms, reloads the list and the sidebar', () => {
    create();
    confirmAll();

    component.confirmDelete(GROUPS[1]);

    expect(service.delete).toHaveBeenCalledWith('Report');
    expect(service.query).toHaveBeenCalledTimes(2);
    expect(menu.reloadCalls).toBe(1);
  });

  it('warns in the confirmation when the group still has items', () => {
    create();
    const spy = spyOn(confirmation, 'confirm').and.returnValue(confirmation);

    component.confirmDelete(GROUPS[0]);

    const message = (spy.calls.mostRecent().args[0] as Confirmation).message!;
    expect(message).toContain('Home');
    expect(message).toContain('1 個選單項目');
  });

  it('does not delete when the user cancels', () => {
    create();
    spyOn(confirmation, 'confirm').and.returnValue(confirmation);

    component.confirmDelete(GROUPS[0]);

    expect(service.delete).not.toHaveBeenCalled();
  });

  it('explains a 409 with the API message and leaves the sidebar alone', () => {
    const title = '選單群組 Home 使用中（選單項目 1 筆），無法刪除；可改為停用。';
    service.delete.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 409, error: { title, itemCount: 1 } })),
    );
    create();
    confirmAll();
    spyOn(messages, 'add');

    component.confirmDelete(GROUPS[0]);

    expect(messages.add).toHaveBeenCalledWith(
      jasmine.objectContaining({ severity: 'error', summary: '刪除失敗', detail: title }),
    );
    expect(menu.reloadCalls).toBe(0);
  });

  it('shows an error toast when the query fails', () => {
    service.query.and.returnValue(throwError(() => new Error('boom')));
    spyOn(messages, 'add');

    create();

    expect(messages.add).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'error' }));
    expect(component.loading()).toBeFalse();
  });
});
