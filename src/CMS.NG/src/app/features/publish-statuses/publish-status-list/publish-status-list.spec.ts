import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';
import { Confirmation, ConfirmationService, MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { of, throwError } from 'rxjs';

import { PublishStatusService } from '../publish-status.service';
import { STATUSES } from '../testing';
import { FILTERS_KEY, PAGE_KEY, PublishStatusList, SORT_KEY } from './publish-status-list';

describe('PublishStatusList', () => {
  let fixture: ComponentFixture<PublishStatusList>;
  let component: PublishStatusList;
  let service: jasmine.SpyObj<PublishStatusService>;
  let confirmation: ConfirmationService;
  let messages: MessageService;

  function create(): void {
    fixture = TestBed.createComponent(PublishStatusList);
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
    service = jasmine.createSpyObj<PublishStatusService>('PublishStatusService', ['query', 'delete']);
    service.query.and.callFake(() => of(structuredClone(STATUSES)));
    service.delete.and.returnValue(of(undefined));

    await TestBed.configureTestingModule({
      imports: [PublishStatusList],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        providePrimeNG(),
        MessageService,
        ConfirmationService,
        { provide: PublishStatusService, useValue: service },
      ],
    }).compileComponents();

    confirmation = TestBed.inject(ConfirmationService);
    messages = TestBed.inject(MessageService);
  });

  afterEach(() => sessionStorage.clear());

  it('loads statuses on init, sorted by pkid, and renders a row each', () => {
    create();

    expect(service.query).toHaveBeenCalledTimes(1);
    expect(component.sort).toEqual({ field: 'pkid', order: 1 });
    expect(rows().length).toBe(3);
    expect(rows()[1].textContent).toContain('上架中');
    expect(rows()[1].querySelectorAll('.pi-check').length).toBe(1);
  });

  it('renders the page report and default 20 rows per page', () => {
    create();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('1–3 筆，共 3 筆');
    expect(component.page.rows).toBe(20);
  });

  it('search() sends filters (false counts as a filter), saves them and resets to page 1', () => {
    create();
    component.page = { first: 20, rows: 20 };
    component.filters = { keyword: '架', isDraft: false, isPublished: null, isDiscontinued: null };

    component.search();

    expect(service.query).toHaveBeenCalledWith(component.filters);
    expect(JSON.parse(sessionStorage.getItem(FILTERS_KEY)!).isDraft).toBeFalse();
    expect(component.page.first).toBe(0);
    expect(component.activeFilterCount).toBe(2);
  });

  it('restores filters, sort and page from session storage', () => {
    sessionStorage.setItem(FILTERS_KEY, JSON.stringify({ isPublished: true }));
    sessionStorage.setItem(SORT_KEY, JSON.stringify({ field: 'description', order: -1 }));
    sessionStorage.setItem(PAGE_KEY, JSON.stringify({ first: 0, rows: 50 }));

    create();

    expect(service.query).toHaveBeenCalledWith(jasmine.objectContaining({ isPublished: true }));
    expect(component.sort).toEqual({ field: 'description', order: -1 });
    expect(component.page.rows).toBe(50);
  });

  it('persists sort and page changes', () => {
    create();

    component.onSort({ field: 'description', order: -1 });
    component.onPage({ first: 10, rows: 10 });

    expect(JSON.parse(sessionStorage.getItem(SORT_KEY)!)).toEqual({ field: 'description', order: -1 });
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

    expect(router.navigate).toHaveBeenCalledWith(['/publish-statuses', 'new']);
  });

  it('confirm message includes the pkid and description, then deletes and reloads', () => {
    create();
    let message = '';
    spyOn(confirmation, 'confirm').and.callFake((c: Confirmation) => {
      message = c.message ?? '';
      c.accept?.();
      return confirmation;
    });

    component.confirmDelete(STATUSES[2]);

    expect(message).toContain('<b>3</b>');
    expect(message).toContain('已下架');
    expect(service.delete).toHaveBeenCalledWith(3);
    expect(service.query).toHaveBeenCalledTimes(2);
  });

  it('warns in the confirm message when the status is in use', () => {
    create();
    let message = '';
    spyOn(confirmation, 'confirm').and.callFake((c: Confirmation) => {
      message = c.message ?? '';
      return confirmation;
    });

    component.confirmDelete(STATUSES[1]);

    expect(message).toContain('使用中');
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
