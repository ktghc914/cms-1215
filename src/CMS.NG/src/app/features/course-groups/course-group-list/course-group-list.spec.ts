import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';
import { Confirmation, ConfirmationService, MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { of, throwError } from 'rxjs';

import { CourseGroupService } from '../course-group.service';
import { COURSE_GROUPS } from '../testing';
import { CourseGroupList, FILTERS_KEY, PAGE_KEY, SORT_KEY } from './course-group-list';

describe('CourseGroupList', () => {
  let fixture: ComponentFixture<CourseGroupList>;
  let component: CourseGroupList;
  let service: jasmine.SpyObj<CourseGroupService>;
  let confirmation: ConfirmationService;
  let messages: MessageService;

  function create(): void {
    fixture = TestBed.createComponent(CourseGroupList);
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
    service = jasmine.createSpyObj<CourseGroupService>('CourseGroupService', ['query', 'delete']);
    service.query.and.callFake(() => of(structuredClone(COURSE_GROUPS)));
    service.delete.and.returnValue(of(undefined));

    await TestBed.configureTestingModule({
      imports: [CourseGroupList],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        providePrimeNG(),
        MessageService,
        ConfirmationService,
        { provide: CourseGroupService, useValue: service },
      ],
    }).compileComponents();

    confirmation = TestBed.inject(ConfirmationService);
    messages = TestBed.inject(MessageService);
  });

  afterEach(() => sessionStorage.clear());

  it('loads course groups on init, sorted by pkid descending, and renders a row each', () => {
    create();

    expect(service.query).toHaveBeenCalledTimes(1);
    expect(component.sort).toEqual({ field: 'pkid', order: -1 });
    expect(rows().length).toBe(3);
    expect(rows()[0].textContent).toContain('數位手繪系列');
    expect(rows()[2].textContent).toContain('ITIL系列認證');
    expect(rows()[2].textContent).toContain('21');
  });

  it('renders the page report and default 20 rows per page', () => {
    create();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('1–3 筆，共 3 筆');
    expect(component.page.rows).toBe(20);
  });

  it('search() sends the keyword, saves it and resets to page 1', () => {
    create();
    component.page = { first: 20, rows: 20 };
    component.filters = { keyword: 'ITIL' };

    component.search();

    expect(service.query).toHaveBeenCalledWith({ keyword: 'ITIL' });
    expect(JSON.parse(sessionStorage.getItem(FILTERS_KEY)!).keyword).toBe('ITIL');
    expect(component.page.first).toBe(0);
    expect(component.activeFilterCount).toBe(1);
  });

  it('restores filters, sort and page from session storage', () => {
    sessionStorage.setItem(FILTERS_KEY, JSON.stringify({ keyword: '系列' }));
    sessionStorage.setItem(SORT_KEY, JSON.stringify({ field: 'description', order: 1 }));
    sessionStorage.setItem(PAGE_KEY, JSON.stringify({ first: 0, rows: 50 }));

    create();

    expect(service.query).toHaveBeenCalledWith(jasmine.objectContaining({ keyword: '系列' }));
    expect(component.sort).toEqual({ field: 'description', order: 1 });
    expect(component.page.rows).toBe(50);
  });

  it('persists sort and page changes', () => {
    create();

    component.onSort({ field: 'description', order: 1 });
    component.onPage({ first: 10, rows: 10 });

    expect(JSON.parse(sessionStorage.getItem(SORT_KEY)!)).toEqual({ field: 'description', order: 1 });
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

    expect(router.navigate).toHaveBeenCalledWith(['/course-groups', 'new']);
  });

  it('confirm message includes the pkid and description, then deletes and reloads', () => {
    create();
    let message = '';
    spyOn(confirmation, 'confirm').and.callFake((c: Confirmation) => {
      message = c.message ?? '';
      c.accept?.();
      return confirmation;
    });

    component.confirmDelete(COURSE_GROUPS[1]);

    expect(message).toContain('<b>38</b>');
    expect(message).toContain('網頁進階設計系列');
    expect(message).not.toContain('使用中');
    expect(service.delete).toHaveBeenCalledWith(38);
    expect(service.query).toHaveBeenCalledTimes(2);
  });

  it('warns in the confirm message when the group is in use', () => {
    create();
    let message = '';
    spyOn(confirmation, 'confirm').and.callFake((c: Confirmation) => {
      message = c.message ?? '';
      return confirmation;
    });

    component.confirmDelete(COURSE_GROUPS[2]);

    expect(message).toContain('使用中');
    expect(message).toContain('課程 21 筆');
    expect(message).toContain('廠商課程群組 1 筆');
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
