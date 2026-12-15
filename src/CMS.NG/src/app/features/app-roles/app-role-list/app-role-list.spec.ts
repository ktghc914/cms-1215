import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';
import { Confirmation, ConfirmationService, MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { of, throwError } from 'rxjs';

import { LookupService } from '../../../core/lookup.service';
import { AppRoleService } from '../app-role.service';
import { ROLES, USERS } from '../testing';
import { AppRoleList, FILTERS_KEY, PAGE_KEY, SORT_KEY } from './app-role-list';

describe('AppRoleList', () => {
  let fixture: ComponentFixture<AppRoleList>;
  let component: AppRoleList;
  let service: jasmine.SpyObj<AppRoleService>;
  let confirmation: ConfirmationService;
  let messages: MessageService;

  function create(): void {
    fixture = TestBed.createComponent(AppRoleList);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  function rows(): HTMLTableRowElement[] {
    return Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLTableRowElement>('tbody tr'),
    );
  }

  beforeEach(async () => {
    sessionStorage.clear();
    service = jasmine.createSpyObj<AppRoleService>('AppRoleService', ['query', 'delete']);
    service.query.and.callFake(() => of(structuredClone(ROLES)));
    service.delete.and.returnValue(of(undefined));

    await TestBed.configureTestingModule({
      imports: [AppRoleList],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        providePrimeNG(),
        MessageService,
        ConfirmationService,
        { provide: AppRoleService, useValue: service },
        { provide: LookupService, useValue: { appUsers: () => of(USERS) } },
      ],
    }).compileComponents();

    confirmation = TestBed.inject(ConfirmationService);
    messages = TestBed.inject(MessageService);
  });

  afterEach(() => sessionStorage.clear());

  it('loads roles on init and renders a row per role', () => {
    create();

    expect(service.query).toHaveBeenCalledTimes(1);
    expect(rows().length).toBe(2);
    expect(rows()[0].textContent).toContain('Admin');
    expect(rows()[0].textContent).toContain('系統管理員');
  });

  it('renders the page report and default 20 rows per page', () => {
    create();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('1–2 筆，共 2 筆');
    expect(component.page.rows).toBe(20);
  });

  it('maps users to { pkid, label } options', () => {
    create();

    expect(component.userOptions).toEqual([
      { pkid: 'helen', label: 'helen (helen)' },
      { pkid: 'jenny', label: 'Jenny_Tsao (jenny)' },
    ]);
  });

  it('search() sends filters, saves them to session storage and resets to page 1', () => {
    create();
    component.page = { first: 20, rows: 20 };
    component.filters = { keyword: 'adm', permissionLevelMin: 1, permissionLevelMax: null, userId: null };

    component.search();

    expect(service.query).toHaveBeenCalledWith(component.filters);
    expect(JSON.parse(sessionStorage.getItem(FILTERS_KEY)!).keyword).toBe('adm');
    expect(component.page.first).toBe(0);
    expect(component.activeFilterCount).toBe(2);
  });

  it('restores filters, sort and page from session storage', () => {
    sessionStorage.setItem(FILTERS_KEY, JSON.stringify({ keyword: 'user' }));
    sessionStorage.setItem(SORT_KEY, JSON.stringify({ field: 'permissionLevel', order: -1 }));
    sessionStorage.setItem(PAGE_KEY, JSON.stringify({ first: 0, rows: 50 }));

    create();

    expect(component.filters.keyword).toBe('user');
    expect(service.query).toHaveBeenCalledWith(jasmine.objectContaining({ keyword: 'user' }));
    expect(component.sort).toEqual({ field: 'permissionLevel', order: -1 });
    expect(component.page.rows).toBe(50);
  });

  it('persists sort and page changes', () => {
    create();

    component.onSort({ field: 'roleName', order: -1 });
    component.onPage({ first: 10, rows: 10 });

    expect(JSON.parse(sessionStorage.getItem(SORT_KEY)!)).toEqual({ field: 'roleName', order: -1 });
    expect(JSON.parse(sessionStorage.getItem(PAGE_KEY)!)).toEqual({ first: 10, rows: 10 });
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

    expect(router.navigate).toHaveBeenCalledWith(['/app-roles', 'new']);
  });

  it('deletes after the user confirms, then reloads', () => {
    create();
    spyOn(confirmation, 'confirm').and.callFake((c: Confirmation) => {
      c.accept?.();
      return confirmation;
    });

    component.confirmDelete(ROLES[1]);

    expect(service.delete).toHaveBeenCalledWith('User');
    expect(service.query).toHaveBeenCalledTimes(2);
  });

  it('does not delete when the user cancels', () => {
    create();
    spyOn(confirmation, 'confirm').and.returnValue(confirmation);

    component.confirmDelete(ROLES[0]);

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
