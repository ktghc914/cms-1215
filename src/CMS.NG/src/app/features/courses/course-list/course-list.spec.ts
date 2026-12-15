import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';
import { Confirmation, ConfirmationService, MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { of, throwError } from 'rxjs';

import { LookupService } from '../../../core/lookup.service';
import { CourseService } from '../course.service';
import {
  CERTIFICATIONS,
  COURSES,
  COURSE_GROUPS,
  JOB_CATEGORIES,
  PARTNERS,
  PUBLISH_STATUSES,
} from '../testing';
import { CourseList, FILTERS_KEY, PAGE_KEY, SORT_KEY } from './course-list';

describe('CourseList', () => {
  let fixture: ComponentFixture<CourseList>;
  let component: CourseList;
  let service: jasmine.SpyObj<CourseService>;
  let lookups: jasmine.SpyObj<LookupService>;
  let confirmation: ConfirmationService;
  let messages: MessageService;

  function create(params: Record<string, string> = {}): HTMLElement {
    fixture = TestBed.createComponent(CourseList);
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

  beforeEach(async () => {
    sessionStorage.clear();
    service = jasmine.createSpyObj<CourseService>('CourseService', ['query', 'delete']);
    service.query.and.callFake(() => of(structuredClone(COURSES)));
    service.delete.and.returnValue(of(undefined));
    lookups = jasmine.createSpyObj<LookupService>('LookupService', [
      'partners',
      'courseGroups',
      'publishStatuses',
      'certifications',
      'jobCategories',
    ]);
    lookups.partners.and.returnValue(of(PARTNERS));
    lookups.courseGroups.and.returnValue(of(COURSE_GROUPS));
    lookups.publishStatuses.and.returnValue(of(PUBLISH_STATUSES));
    lookups.certifications.and.returnValue(of(CERTIFICATIONS));
    lookups.jobCategories.and.returnValue(of(JOB_CATEGORIES));

    await TestBed.configureTestingModule({
      imports: [CourseList],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        providePrimeNG(),
        MessageService,
        ConfirmationService,
        { provide: CourseService, useValue: service },
        { provide: LookupService, useValue: lookups },
      ],
    }).compileComponents();

    confirmation = TestBed.inject(ConfirmationService);
    messages = TestBed.inject(MessageService);
  });

  afterEach(() => sessionStorage.clear());

  it('loads courses sorted by displayOrder and renders FK labels, not raw ids', () => {
    create();

    expect(service.query).toHaveBeenCalledTimes(1);
    expect(component.sort).toEqual({ field: 'displayOrder', order: 1 });
    expect(rows().length).toBe(2);
    const az = rows()[1].textContent!;
    expect(az).toContain('Azure 基礎');
    expect(az).toContain('Microsoft');
    expect(az).toContain('ITIL系列認證');
    expect(az).toContain('上架中');
    expect(az).toContain('2025-01-10');
    expect(az).toContain('9,000');
    expect(az).toContain('1.5');
  });

  it('links FK labels to their detail pages and shows a dash for a null course group', () => {
    const el = create();

    const links = Array.from(rows()[1].querySelectorAll('a.fk-link')).map((a) => a.getAttribute('href'));
    expect(links).toEqual(['/partners/1', '/course-groups/15', '/publish-statuses/2']);
    expect(rows()[0].querySelectorAll('a.fk-link').length).toBe(2);
    expect(el.textContent).toContain('1–2 筆，共 2 筆');
  });

  it('shows child counts only when the course is in use', () => {
    create();

    const inUse = (r: HTMLTableRowElement) => r.querySelector('[data-testid=inUse]')!.textContent!.trim();
    expect(inUse(rows()[0])).toBe('—');
    expect(inUse(rows()[1])).toBe('2 / 1 / 0');
  });

  it('maps lookups to dropdown options', () => {
    create();

    expect(component.partnerOptions()).toEqual([
      { pkid: 1, label: 'Microsoft' },
      { pkid: 2, label: 'Cisco' },
    ]);
    expect(component.certificationOptions()[0]).toEqual({ pkid: 5, label: 'Cisco Certified CCNA' });
    expect(component.jobCategoryOptions().length).toBe(2);
  });

  it('still loads the list when a lookup fails', () => {
    lookups.certifications.and.returnValue(throwError(() => new Error('boom')));

    create();

    expect(rows().length).toBe(2);
    expect(component.certificationOptions()).toEqual([]);
    expect(component.partnerOptions().length).toBe(2);
  });

  it('search() converts date pickers to yyyy-MM-dd (local date) and saves the filters', () => {
    create();
    component.page = { first: 20, rows: 20 };
    component.filters.partnerPkid = 1;
    component.filters.canRepeat = false;
    component.dates.scheduleOnFrom = new Date(2025, 0, 1, 0, 0);
    component.dates.scheduleOffTo = new Date(2035, 11, 31, 23, 30);

    component.search();

    const sent = service.query.calls.mostRecent().args[0];
    expect(sent).toEqual(
      jasmine.objectContaining({
        partnerPkid: 1,
        canRepeat: false,
        scheduleOnFrom: '2025-01-01',
        scheduleOnTo: null,
        scheduleOffTo: '2035-12-31',
      }),
    );
    expect(JSON.parse(sessionStorage.getItem(FILTERS_KEY)!).scheduleOnFrom).toBe('2025-01-01');
    expect(component.page.first).toBe(0);
    expect(component.activeFilterCount).toBe(4);
  });

  it('restores filters (incl. date pickers), sort and page from session storage', () => {
    sessionStorage.setItem(
      FILTERS_KEY,
      JSON.stringify({ keyword: 'AZ', scheduleOffFrom: '2030-02-03' }),
    );
    sessionStorage.setItem(SORT_KEY, JSON.stringify({ field: 'partner.name', order: -1 }));
    sessionStorage.setItem(PAGE_KEY, JSON.stringify({ first: 0, rows: 50 }));

    create();

    expect(service.query).toHaveBeenCalledWith(
      jasmine.objectContaining({ keyword: 'AZ', scheduleOffFrom: '2030-02-03' }),
    );
    const d = component.dates.scheduleOffFrom!;
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2030, 1, 3]);
    expect(component.sort).toEqual({ field: 'partner.name', order: -1 });
    expect(component.page.rows).toBe(50);
  });

  it('an incoming FK query param replaces the saved filters', () => {
    sessionStorage.setItem(FILTERS_KEY, JSON.stringify({ keyword: 'old', canRepeat: true }));

    create({ courseGroupPkid: '15' });

    const sent = service.query.calls.mostRecent().args[0];
    expect(sent.courseGroupPkid).toBe(15);
    expect(sent.keyword).toBeNull();
    expect(sent.canRepeat).toBeNull();
    expect(JSON.parse(sessionStorage.getItem(FILTERS_KEY)!).courseGroupPkid).toBe(15);
  });

  it('persists sort and page changes', () => {
    create();

    component.onSort({ field: 'title', order: -1 });
    component.onPage({ first: 10, rows: 10 });

    expect(JSON.parse(sessionStorage.getItem(SORT_KEY)!)).toEqual({ field: 'title', order: -1 });
    expect(JSON.parse(sessionStorage.getItem(PAGE_KEY)!)).toEqual({ first: 10, rows: 10 });
  });

  it('clearFilters() resets filters and date pickers, then re-queries', () => {
    create();
    component.filters.keyword = 'x';
    component.dates.scheduleOnTo = new Date(2025, 0, 1);

    component.clearFilters();

    expect(component.filters.keyword).toBeNull();
    expect(component.dates.scheduleOnTo).toBeNull();
    expect(component.activeFilterCount).toBe(0);
    expect(service.query).toHaveBeenCalledTimes(2);
  });

  it('add() navigates to the new form', () => {
    create();
    const router = TestBed.inject(Router);
    spyOn(router, 'navigate');

    component.add();

    expect(router.navigate).toHaveBeenCalledWith(['/courses', 'new']);
  });

  it('confirm message includes the pkid and title, then deletes and reloads', () => {
    create();
    let message = '';
    spyOn(confirmation, 'confirm').and.callFake((c: Confirmation) => {
      message = c.message ?? '';
      c.accept?.();
      return confirmation;
    });

    component.confirmDelete(COURSES[0]);

    expect(message).toContain('<b>101</b>');
    expect(message).toContain('CCNA 實作');
    expect(message).toContain('關聯會一併移除');
    expect(service.delete).toHaveBeenCalledWith(101);
    expect(service.query).toHaveBeenCalledTimes(2);
  });

  it('warns in the confirm message when the course is in use', () => {
    create();
    let message = '';
    spyOn(confirmation, 'confirm').and.callFake((c: Confirmation) => {
      message = c.message ?? '';
      return confirmation;
    });

    component.confirmDelete(COURSES[1]);

    expect(message).toContain('使用中');
    expect(message).toContain('課程問答 2 筆');
    expect(message).toContain('相關連結 1 筆');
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
