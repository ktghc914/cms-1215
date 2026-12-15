import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';
import { Confirmation, ConfirmationService, MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { of, throwError } from 'rxjs';

import { LookupService } from '../../../core/lookup.service';
import { Course } from '../course.model';
import { CourseService } from '../course.service';
import {
  CERTIFICATIONS,
  COURSE_DETAIL,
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
    service = jasmine.createSpyObj<CourseService>('CourseService', [
      'query',
      'delete',
      'getById',
      'update',
    ]);
    service.query.and.callFake(() => of(structuredClone(COURSES)));
    service.delete.and.returnValue(of(undefined));
    service.getById.and.callFake((pkid: number) =>
      of(
        pkid === COURSE_DETAIL.pkid
          ? structuredClone(COURSE_DETAIL)
          : ({ ...structuredClone(COURSES[0]), friendlyUrl: 'ccna', certifications: [], jobCategories: [] } as Course),
      ),
    );
    service.update.and.returnValue(of(undefined));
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

  it('links read-only FK labels to their detail pages and shows a dash for a null course group', () => {
    const el = create();

    // 上架狀態 is editable in place, so it is plain text (a link would navigate on the first click).
    const links = Array.from(rows()[1].querySelectorAll('a.fk-link')).map((a) => a.getAttribute('href'));
    expect(links).toEqual(['/partners/1', '/course-groups/15']);
    expect(rows()[0].querySelectorAll('a.fk-link').length).toBe(1);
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

  describe('in-place editing', () => {
    /** rows()[0] is COURSES[0] (pkid 101, displayOrder 0); rows()[1] is pkid 100. */
    function cell(row: number, field: string): HTMLTableCellElement {
      return rows()[row].querySelector<HTMLTableCellElement>(`td[data-field=${field}]`)!;
    }

    function dblclick(td: HTMLElement): void {
      td.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      fixture.detectChanges();
    }

    function input(td: HTMLElement): HTMLInputElement {
      return td.querySelector<HTMLInputElement>('input:not([type=hidden])')!;
    }

    function type(td: HTMLElement, value: string): void {
      const el = input(td);
      el.value = value;
      el.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    }

    /** Focus leaves the cell (relatedTarget outside the cell). */
    function blur(td: HTMLElement): void {
      input(td).dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
      fixture.detectChanges();
    }

    function lastRequest() {
      return service.update.calls.mostRecent().args[0];
    }

    it('double-click enters edit mode; a single click does not', async () => {
      create();
      const td = cell(0, 'title');

      td.click();
      fixture.detectChanges();
      expect(component.editing()).toBeNull();
      expect(input(td)).toBeNull();

      dblclick(td);
      await fixture.whenStable(); // ngModel writes the editor value asynchronously
      expect(component.editing()).toEqual({ pkid: 101, field: 'title' });
      expect(input(cell(0, 'title')).value).toBe('CCNA 實作');
      expect(document.activeElement).toBe(input(cell(0, 'title')));
    });

    it('the read-only columns 主代碼 / 原廠 / 課程群組 cannot be edited', () => {
      create();

      for (const field of ['pkid', 'partner', 'courseGroup']) {
        const td = cell(1, field);
        expect(td.classList).not.toContain('editable');
        dblclick(td);
        expect(component.editing()).withContext(field).toBeNull();
        expect(td.querySelector('input, p-select, p-datepicker, p-checkbox')).withContext(field).toBeNull();
      }
    });

    it('uses an editor that matches the column type', () => {
      create();
      const editorIn = (field: string) => {
        dblclick(cell(1, field));
        const td = cell(1, field);
        component.cancelEdit();
        return td;
      };

      expect(editorIn('title').querySelector('input[type=text]')).not.toBeNull();
      dblclick(cell(1, 'hour'));
      expect(cell(1, 'hour').querySelector('input[type=number]')).not.toBeNull();
      component.cancelEdit();
      dblclick(cell(1, 'scheduleOn'));
      expect(cell(1, 'scheduleOn').querySelector('p-datepicker')).not.toBeNull();
      component.cancelEdit();
      dblclick(cell(1, 'publishStatusPkid'));
      expect(cell(1, 'publishStatusPkid').querySelector('p-select')).not.toBeNull();
      component.cancelEdit();
      dblclick(cell(1, 'canRepeat'));
      expect(cell(1, 'canRepeat').querySelector('p-checkbox')).not.toBeNull();
    });

    it('blur persists the change via GET-by-id then PUT, keeping long text and n-n links', () => {
      create();
      const td = cell(1, 'title');
      dblclick(td);
      type(td, '  Azure 基礎（新版）  ');

      blur(td);

      expect(service.getById).toHaveBeenCalledWith(100);
      expect(service.update).toHaveBeenCalledTimes(1);
      const sent = lastRequest();
      expect(sent.pkid).toBe(100);
      expect(sent.title).toBe('Azure 基礎（新版）');
      expect(sent.friendlyUrl).toBe('az-900');
      expect(sent.outline).toBe('第一章\n第二章');
      expect(sent.certificationPkids).toEqual([1]);
      expect(sent.jobCategoryPkids).toEqual([16, 1]);
      expect(component.editing()).toBeNull();
      expect(cell(1, 'title').textContent!.trim()).toBe('Azure 基礎（新版）');
    });

    it('blur to an element inside the same cell does not commit', () => {
      create();
      const td = cell(1, 'title');
      dblclick(td);
      const inner = document.createElement('button');
      td.appendChild(inner);

      input(td).dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: inner }));

      expect(service.update).not.toHaveBeenCalled();
      expect(component.editing()).not.toBeNull();
    });

    it('an unchanged value leaves edit mode without calling the API', () => {
      create();
      const td = cell(1, 'hour');
      dblclick(td);

      blur(td);

      expect(service.update).not.toHaveBeenCalled();
      expect(component.editing()).toBeNull();
    });

    it('saves numbers, the 上架狀態 dropdown, dates and the 允許重聽 checkbox with the right types', async () => {
      create();

      dblclick(cell(1, 'listPrice'));
      type(cell(1, 'listPrice'), '12000');
      blur(cell(1, 'listPrice'));
      expect(lastRequest().listPrice).toBe(12000);

      dblclick(cell(1, 'publishStatusPkid'));
      component.onDraftChange(1);
      component.commit();
      fixture.detectChanges();
      expect(lastRequest().publishStatusPkid).toBe(1);
      expect(cell(1, 'publishStatusPkid').textContent!.trim()).toBe('草稿');

      dblclick(cell(1, 'scheduleOff'));
      component.onDraftChange(new Date(2036, 0, 31, 23, 30)); // local date, not UTC-shifted
      component.commit();
      expect(lastRequest().scheduleOff).toBe('2036-01-31');

      dblclick(cell(1, 'canRepeat'));
      await fixture.whenStable();
      input(cell(1, 'canRepeat')).click(); // true → false
      fixture.detectChanges();
      blur(cell(1, 'canRepeat'));
      expect(lastRequest().canRepeat).toBeFalse();
      expect(service.update).toHaveBeenCalledTimes(4);
    });

    it('Escape cancels the edit without saving', () => {
      create();
      const td = cell(1, 'title');
      dblclick(td);
      type(td, 'changed');

      input(td).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      fixture.detectChanges();

      expect(component.editing()).toBeNull();
      expect(service.update).not.toHaveBeenCalled();
      expect(cell(1, 'title').textContent!.trim()).toBe('Azure 基礎');
    });

    describe('validation blocks invalid edits and keeps the cell in edit mode', () => {
      function expectBlocked(field: string, message: string): void {
        const td = cell(1, field);
        expect(service.update).not.toHaveBeenCalled();
        expect(component.editing()).toEqual(jasmine.objectContaining({ pkid: 100, field }));
        expect(td.querySelector('.cell-error')?.textContent).toContain(message);
      }

      it('required text cannot be cleared (whitespace counts as empty)', () => {
        create();
        dblclick(cell(1, 'courseId'));
        type(cell(1, 'courseId'), '   ');
        blur(cell(1, 'courseId'));
        expectBlocked('courseId', '簡介代碼為必填');
      });

      it('text longer than the column allows is rejected', () => {
        create();
        dblclick(cell(1, 'prodCourseId'));
        type(cell(1, 'prodCourseId'), 'x'.repeat(51));
        blur(cell(1, 'prodCourseId'));
        expectBlocked('prodCourseId', '最多 50 字');
      });

      for (const [field, label] of [
        ['hour', '時數'],
        ['listPrice', '定價'],
        ['learningCredit', '點數'],
      ]) {
        it(`${label} must be a non-negative number and cannot be cleared`, () => {
          create();
          dblclick(cell(1, field));
          type(cell(1, field), '-1');
          blur(cell(1, field));
          expectBlocked(field, `${label}不可小於 0`);

          type(cell(1, field), '');
          blur(cell(1, field));
          expectBlocked(field, `${label}為必填`);
        });
      }

      it('時數 must be a whole number and 點數 allows one decimal place', () => {
        create();
        dblclick(cell(1, 'hour'));
        type(cell(1, 'hour'), '1.5');
        blur(cell(1, 'hour'));
        expectBlocked('hour', '時數必須是整數');

        component.cancelEdit();
        dblclick(cell(1, 'learningCredit'));
        type(cell(1, 'learningCredit'), '1.25');
        blur(cell(1, 'learningCredit'));
        expectBlocked('learningCredit', '最多 1 位小數');
      });

      it('dates are required and must be valid', () => {
        create();
        dblclick(cell(1, 'scheduleOn'));
        component.onDraftChange(null);
        component.commit();
        fixture.detectChanges();
        expectBlocked('scheduleOn', '上架日期為必填');

        component.onDraftChange(new Date('not a date'));
        component.commit();
        fixture.detectChanges();
        expectBlocked('scheduleOn', '不是有效的日期');
      });

      it('上架日期 must not be after 下架日期 (and vice versa); equal is allowed', () => {
        create(); // row 1: 2025-01-10 ~ 2035-01-10
        dblclick(cell(1, 'scheduleOn'));
        component.onDraftChange(new Date(2035, 0, 11));
        component.commit();
        fixture.detectChanges();
        expectBlocked('scheduleOn', '上架日期不可晚於下架日期');

        component.cancelEdit();
        dblclick(cell(1, 'scheduleOff'));
        component.onDraftChange(new Date(2025, 0, 9));
        component.commit();
        fixture.detectChanges();
        expectBlocked('scheduleOff', '下架日期不可早於上架日期');

        component.onDraftChange(new Date(2025, 0, 10));
        component.commit();
        expect(lastRequest().scheduleOff).toBe('2025-01-10');
      });

      it('fixing the value clears the error and the next blur saves', () => {
        create();
        dblclick(cell(1, 'hour'));
        type(cell(1, 'hour'), '-3');
        blur(cell(1, 'hour'));
        expect(component.editError()).not.toBeNull();

        type(cell(1, 'hour'), '14');
        expect(component.editError()).toBeNull();
        blur(cell(1, 'hour'));

        expect(lastRequest().hour).toBe(14);
        expect(component.editing()).toBeNull();
      });
    });

    it('a failed save reverts the cell to its previous value and shows the error', () => {
      service.update.and.returnValue(
        throwError(() => ({ status: 400, error: { title: '下架日期不可早於上架日期。' } })),
      );
      spyOn(messages, 'add');
      create();
      dblclick(cell(1, 'hour'));
      type(cell(1, 'hour'), '21');

      blur(cell(1, 'hour'));

      expect(service.update).toHaveBeenCalled();
      expect(component.courses().find((c) => c.pkid === 100)!.hour).toBe(7);
      expect(cell(1, 'hour').textContent!.trim()).toBe('7');
      expect(messages.add).toHaveBeenCalledWith(
        jasmine.objectContaining({ severity: 'error', summary: '儲存失敗' }),
      );
    });

    it('a failed 上架狀態 save restores the label too', () => {
      service.getById.and.returnValue(throwError(() => new Error('boom')));
      create();
      dblclick(cell(1, 'publishStatusPkid'));
      component.onDraftChange(1);
      component.commit();
      fixture.detectChanges();

      expect(cell(1, 'publishStatusPkid').textContent!.trim()).toBe('上架中');
      expect(component.courses().find((c) => c.pkid === 100)!.publishStatusPkid).toBe(2);
    });

    it('focus moving into an open date-picker overlay is not a blur; closing it commits', fakeAsync(() => {
      create();
      dblclick(cell(1, 'scheduleOn'));
      tick();
      component.onOverlayShow(); // focusing the input opens the calendar

      // Clicking a day in the body-appended overlay blurs the input first…
      (document.activeElement as HTMLElement).blur();
      fixture.detectChanges();
      expect(service.update).not.toHaveBeenCalled();
      expect(component.editing()).not.toBeNull();

      // …then the date is selected and the overlay closes with focus outside the cell.
      component.onDraftChange(new Date(2025, 5, 1));
      component.onOverlayHide();
      tick();

      expect(lastRequest().scheduleOn).toBe('2025-06-01');
    }));
  });
});
