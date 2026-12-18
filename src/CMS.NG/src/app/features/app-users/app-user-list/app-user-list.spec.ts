import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';
import { Confirmation, ConfirmationService, MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { of, throwError } from 'rxjs';

import { LookupService } from '../../../core/lookup.service';
import { AppUserService } from '../app-user.service';
import { ROLES, USERS } from '../testing';
import { AppUserList, FILTERS_KEY, PAGE_KEY, SORT_KEY } from './app-user-list';

describe('AppUserList', () => {
  let fixture: ComponentFixture<AppUserList>;
  let component: AppUserList;
  let service: jasmine.SpyObj<AppUserService>;
  let confirmation: ConfirmationService;
  let messages: MessageService;

  function create(params: Record<string, string> = {}): void {
    fixture = TestBed.createComponent(AppUserList);
    component = fixture.componentInstance;
    for (const [k, v] of Object.entries(params)) fixture.componentRef.setInput(k, v);
    fixture.detectChanges();
  }

  function rows(): HTMLTableRowElement[] {
    return Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLTableRowElement>('tbody tr'),
    );
  }

  beforeEach(async () => {
    sessionStorage.clear();
    service = jasmine.createSpyObj<AppUserService>('AppUserService', ['query', 'delete']);
    service.query.and.callFake(() => of(structuredClone(USERS)));
    service.delete.and.returnValue(of(undefined));

    await TestBed.configureTestingModule({
      imports: [AppUserList],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        providePrimeNG(),
        MessageService,
        ConfirmationService,
        { provide: AppUserService, useValue: service },
        { provide: LookupService, useValue: { appRoles: () => of(ROLES) } },
      ],
    }).compileComponents();

    confirmation = TestBed.inject(ConfirmationService);
    messages = TestBed.inject(MessageService);
  });

  afterEach(() => sessionStorage.clear());

  it('loads users on init and renders a row per user, newest first by default', () => {
    create();

    expect(service.query).toHaveBeenCalledTimes(1);
    expect(component.sort).toEqual({ field: 'pkid', order: -1 });
    expect(rows().length).toBe(2);
    expect(rows()[0].textContent).toContain('helen@example.com');
    expect(rows()[0].querySelector('[data-testid=isActive]')?.textContent).toContain('啟用');
    expect(rows()[1].querySelector('[data-testid=isActive]')?.textContent).toContain('停用');
  });

  it('shows the stored password-updated time as is, without a UTC shift', () => {
    create();

    expect(rows()[0].textContent).toContain('2026-03-10 07:30');
  });

  it('renders the page report and default 20 rows per page', () => {
    create();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('1–2 筆，共 2 筆');
    expect(component.page.rows).toBe(20);
  });

  it('never renders anything password-hash-like', () => {
    create();

    expect((fixture.nativeElement as HTMLElement).innerHTML).not.toMatch(/hash/i);
  });

  it('maps roles to { pkid, label } options', () => {
    create();

    expect(component.roleOptions).toEqual([
      { pkid: 'Admin', label: 'Administrator (Admin)' },
      { pkid: 'User', label: 'User (User)' },
    ]);
  });

  it('search() sends filters (with ISO dates), saves them and resets to page 1', () => {
    create();
    component.page = { first: 20, rows: 20 };
    component.filters.keyword = 'hel';
    component.filters.isActive = false;
    component.dates = { from: new Date(2026, 2, 1), to: new Date(2026, 2, 31) };

    component.search();

    expect(service.query).toHaveBeenCalledWith(
      jasmine.objectContaining({
        keyword: 'hel',
        isActive: false,
        passwordUpdatedFrom: '2026-03-01',
        passwordUpdatedTo: '2026-03-31',
      }),
    );
    expect(JSON.parse(sessionStorage.getItem(FILTERS_KEY)!).keyword).toBe('hel');
    expect(component.page.first).toBe(0);
    expect(component.activeFilterCount).toBe(4);
  });

  it('restores filters, dates, sort and page from session storage', () => {
    sessionStorage.setItem(
      FILTERS_KEY,
      JSON.stringify({ keyword: 'adm', passwordUpdatedFrom: '2026-01-02' }),
    );
    sessionStorage.setItem(SORT_KEY, JSON.stringify({ field: 'userName', order: 1 }));
    sessionStorage.setItem(PAGE_KEY, JSON.stringify({ first: 0, rows: 50 }));

    create();

    expect(component.filters.keyword).toBe('adm');
    expect(component.dates.from).toEqual(new Date(2026, 0, 2));
    expect(service.query).toHaveBeenCalledWith(jasmine.objectContaining({ keyword: 'adm' }));
    expect(component.sort).toEqual({ field: 'userName', order: 1 });
    expect(component.page.rows).toBe(50);
  });

  it('a ?roleId= query param replaces the saved filters', () => {
    sessionStorage.setItem(FILTERS_KEY, JSON.stringify({ keyword: 'old', isActive: true }));

    create({ roleId: 'Admin' });

    expect(component.filters.keyword).toBeNull();
    expect(component.filters.isActive).toBeNull();
    expect(service.query).toHaveBeenCalledWith(jasmine.objectContaining({ roleId: 'Admin' }));
  });

  it('persists sort and page changes', () => {
    create();

    component.onSort({ field: 'userName', order: -1 });
    component.onPage({ first: 10, rows: 10 });

    expect(JSON.parse(sessionStorage.getItem(SORT_KEY)!)).toEqual({ field: 'userName', order: -1 });
    expect(JSON.parse(sessionStorage.getItem(PAGE_KEY)!)).toEqual({ first: 10, rows: 10 });
  });

  it('clearFilters() resets filters and dates and re-queries', () => {
    create();
    component.filters.keyword = 'x';
    component.dates.from = new Date(2026, 0, 1);

    component.clearFilters();

    expect(component.filters.keyword).toBeNull();
    expect(component.dates.from).toBeNull();
    expect(component.activeFilterCount).toBe(0);
    expect(service.query).toHaveBeenCalledTimes(2);
  });

  it('add() navigates to the new form', () => {
    create();
    const router = TestBed.inject(Router);
    spyOn(router, 'navigate');

    component.add();

    expect(router.navigate).toHaveBeenCalledWith(['/app-users', 'new']);
  });

  it('confirms with the user name and id, mentions role removal, then deletes and reloads', () => {
    create();
    let message = '';
    spyOn(confirmation, 'confirm').and.callFake((c: Confirmation) => {
      message = c.message ?? '';
      c.accept?.();
      return confirmation;
    });

    component.confirmDelete(USERS[0]);

    expect(message).toContain('Helen（helen@example.com）');
    expect(message).toContain('2 個角色');
    expect(service.delete).toHaveBeenCalledWith('helen@example.com');
    expect(service.query).toHaveBeenCalledTimes(2);
  });

  it('does not delete when the user cancels', () => {
    create();
    spyOn(confirmation, 'confirm').and.returnValue(confirmation);

    component.confirmDelete(USERS[1]);

    expect(service.delete).not.toHaveBeenCalled();
  });

  it('shows an error toast when the query fails', () => {
    service.query.and.returnValue(throwError(() => new Error('boom')));
    spyOn(messages, 'add');

    create();

    expect(messages.add).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'error' }));
    expect(component.loading()).toBeFalse();
  });
});
