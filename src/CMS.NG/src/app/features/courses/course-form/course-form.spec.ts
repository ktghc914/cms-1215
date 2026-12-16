import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { of, throwError } from 'rxjs';

import { provideRowAuditStub, rowAuditBadgeInputs } from '../../../core/row-audit/testing';
import { toIsoDate } from '../../../core/date.util';
import { LookupService } from '../../../core/lookup.service';
import { CourseService } from '../course.service';
import {
  CERTIFICATIONS,
  COURSE_DETAIL,
  COURSE_GROUPS,
  JOB_CATEGORIES,
  PARTNERS,
  PUBLISH_STATUSES,
} from '../testing';
import { CourseForm } from './course-form';

describe('CourseForm', () => {
  let fixture: ComponentFixture<CourseForm>;
  let component: CourseForm;
  let service: jasmine.SpyObj<CourseService>;
  let lookups: jasmine.SpyObj<LookupService>;
  let router: Router;
  let messages: MessageService;

  function create(id?: string): HTMLElement {
    fixture = TestBed.createComponent(CourseForm);
    component = fixture.componentInstance;
    if (id) fixture.componentRef.setInput('id', id);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function fillRequired(): void {
    component.form.patchValue({
      title: '  Kubernetes 實戰 ',
      courseId: ' K8S-01 ',
      prodCourseId: 'K8S',
      friendlyUrl: 'k8s',
      partnerPkid: 1,
      publishStatusPkid: 1,
    });
  }

  /** The Save/Cancel toolbar is sticky (below the 56px topbar, above fields) and keeps both buttons. */
  function expectStickyToolbar(el: HTMLElement): void {
    const bar = el.querySelector<HTMLElement>('[data-testid=form-actions]');
    expect(bar).withContext('toolbar').not.toBeNull();
    expect(bar!.classList).toContain('sticky-actions');
    const style = getComputedStyle(bar!);
    expect(style.position).toBe('sticky');
    expect(style.top).toBe('56px');
    expect(Number(style.zIndex)).toBeGreaterThan(0);
    expect(Number(style.zIndex)).toBeLessThan(80); // under mobile mask / sidebar / topbar

    const save = bar!.querySelector('[data-testid=save] button');
    const cancel = bar!.querySelector('[data-testid=cancel] button');
    expect(save?.textContent).toContain('儲存');
    expect(save?.getAttribute('type')).toBe('submit');
    expect(cancel?.textContent).toContain('取消');
  }

  beforeEach(async () => {
    service =jasmine.createSpyObj<CourseService>('CourseService', ['getById', 'create', 'update']);
    service.getById.and.callFake(() => of(structuredClone(COURSE_DETAIL)));
    service.create.and.returnValue(of({ ...structuredClone(COURSE_DETAIL), pkid: 5000 }));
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
      imports: [CourseForm],
      providers: [
        provideRowAuditStub(),
        provideRouter([]),
        provideNoopAnimations(),
        providePrimeNG(),
        MessageService,
        { provide: CourseService, useValue: service },
        { provide: LookupService, useValue: lookups },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    messages = TestBed.inject(MessageService);
    spyOn(router, 'navigate').and.resolveTo(true);
  });

  describe('add mode', () => {
    let el: HTMLElement;
    beforeEach(() => (el = create()));

    it('loads all five lookups, maps them to options and has no pkid field', () => {
      expect(component.isEdit()).toBeFalse();
      expect(service.getById).not.toHaveBeenCalled();
      expect(component.partnerOptions()[0]).toEqual({ pkid: 1, label: 'Microsoft' });
      expect(component.courseGroupOptions().length).toBe(2);
      expect(component.publishStatusOptions().length).toBe(2);
      expect(component.certificationOptions()[0]).toEqual({ pkid: 5, label: 'Cisco Certified CCNA' });
      expect(component.jobCategoryOptions().length).toBe(2);
      expect(el.querySelector('[data-testid=pkid]')).toBeNull();
      expect(el.querySelector('h1')?.textContent).toContain('新增課程');
    });

    it('pins the Save/Cancel toolbar with sticky styling', () => {
      expectStickyToolbar(el);
    });

    it('renders multiselects for n-n and textareas for the eight long-text fields', () => {
      expect(el.querySelectorAll('p-multiselect').length).toBe(2);
      expect(el.querySelectorAll('textarea').length).toBe(8);
    });

    it('defaults ScheduleOn to today and ScheduleOff to 10 years later', () => {
      const on = component.form.controls.scheduleOn.value!;
      const off = component.form.controls.scheduleOff.value!;
      expect(toIsoDate(on)).toBe(toIsoDate(new Date()));
      expect(off.getFullYear()).toBe(on.getFullYear() + 10);
      expect(off.getMonth()).toBe(on.getMonth());
    });

    it('moves ScheduleOff with ScheduleOn until ScheduleOff is edited', () => {
      component.form.controls.scheduleOn.setValue(new Date(2026, 5, 3));
      expect(toIsoDate(component.form.controls.scheduleOff.value)).toBe('2036-06-03');

      component.form.controls.scheduleOff.setValue(new Date(2027, 0, 1));
      component.form.controls.scheduleOff.markAsDirty();
      component.form.controls.scheduleOn.setValue(new Date(2026, 6, 1));
      expect(toIsoDate(component.form.controls.scheduleOff.value)).toBe('2027-01-01');
    });

    it('requires title, codes, friendly URL, partner and publish status', () => {
      component.save();

      expect(service.create).not.toHaveBeenCalled();
      for (const name of [
        'title',
        'courseId',
        'prodCourseId',
        'friendlyUrl',
        'partnerPkid',
        'publishStatusPkid',
      ] as const) {
        expect(component.showError(name)).withContext(name).toBeTrue();
      }
      expect(component.showError('courseGroupPkid')).toBeFalse(); // optional
    });

    it('rejects whitespace-only and over-length text', () => {
      const c = component.form.controls;
      c.title.setValue('   ');
      expect(c.title.invalid).toBeTrue();
      c.courseId.setValue('x'.repeat(51));
      expect(c.courseId.invalid).toBeTrue();
      c.material.setValue('x'.repeat(501));
      expect(c.material.invalid).toBeTrue();
      c.note.setValue('x'.repeat(4001));
      expect(c.note.invalid).toBeTrue();
      c.outline.setValue('x'.repeat(10000));
      expect(c.outline.valid).toBeTrue(); // nvarchar(max)
    });

    it('rejects ScheduleOff before ScheduleOn', () => {
      fillRequired();
      component.form.controls.scheduleOn.setValue(new Date(2026, 5, 3));
      component.form.controls.scheduleOff.setValue(new Date(2026, 5, 2));

      component.save();

      expect(component.form.hasError('scheduleOrder')).toBeTrue();
      expect(service.create).not.toHaveBeenCalled();
      fixture.detectChanges();
      expect(el.querySelector('[data-testid=scheduleOrderError]')).not.toBeNull();
    });

    it('creates with trimmed text, null blanks, ISO dates and n-n ids, then opens the record', () => {
      fillRequired();
      component.form.patchValue({
        courseGroupPkid: 15,
        scheduleOn: new Date(2026, 0, 31),
        learningCredit: 2.5,
        outline: '  第一章  ',
        note: '   ',
        certificationPkids: [1, 5],
        jobCategoryPkids: [16],
      });

      component.save();

      const sent = service.create.calls.mostRecent().args[0];
      expect(sent).toEqual(
        jasmine.objectContaining({
          pkid: 0,
          title: 'Kubernetes 實戰',
          courseId: 'K8S-01',
          officialTitle: null,
          courseGroupPkid: 15,
          scheduleOn: '2026-01-31',
          scheduleOff: '2036-01-31',
          learningCredit: 2.5,
          canRepeat: false,
          outline: '第一章',
          note: null,
          certificationPkids: [1, 5],
          jobCategoryPkids: [16],
        }),
      );
      expect(router.navigate).toHaveBeenCalledWith(['/courses', 5000]);
    });

    it('sends null when the optional course group is cleared', () => {
      fillRequired();
      component.form.controls.courseGroupPkid.setValue(null);

      component.save();

      expect(service.create.calls.mostRecent().args[0].courseGroupPkid).toBeNull();
    });

    it('shows the API error and stays on the page when create fails', () => {
      service.create.and.returnValue(
        throwError(() => new HttpErrorResponse({ status: 400, error: { title: '驗證失敗' } })),
      );
      spyOn(messages, 'add');
      fillRequired();

      component.save();

      expect(messages.add).toHaveBeenCalledWith(
        jasmine.objectContaining({ severity: 'error', detail: '驗證失敗' }),
      );
      expect(router.navigate).not.toHaveBeenCalled();
      expect(component.saving()).toBeFalse();
    });

    it('cancel() returns to the list', () => {
      component.cancel();

      expect(router.navigate).toHaveBeenCalledWith(['/courses']);
    });
  });

  describe('edit mode', () => {
    let el: HTMLElement;
    beforeEach(() => (el = create('100')));

    it('loads the course by numeric id and patches every field, keeping the loaded ScheduleOff', () => {
      expect(service.getById).toHaveBeenCalledWith(100);
      const v = component.form.getRawValue();
      expect(v.title).toBe('Azure 基礎');
      expect(v.officialTitle).toBe('Microsoft Azure Fundamentals');
      expect(v.friendlyUrl).toBe('az-900');
      expect(v.courseGroupPkid).toBe(15);
      expect(toIsoDate(v.scheduleOn)).toBe('2025-01-10');
      expect(toIsoDate(v.scheduleOff)).toBe('2035-01-10');
      expect(v.learningCredit).toBe(1.5);
      expect(v.canRepeat).toBeTrue();
      expect(v.outline).toBe('第一章\n第二章');
      expect(v.material).toBe('');
      expect(v.certificationPkids).toEqual([1]);
      expect(v.jobCategoryPkids).toEqual([16, 1]);
    });

    it('pins the Save/Cancel toolbar with sticky styling', () => {
      expectStickyToolbar(el);
    });

    it('keeps the loaded ScheduleOff when ScheduleOn changes', () => {
      component.form.controls.scheduleOn.setValue(new Date(2025, 2, 1));

      expect(toIsoDate(component.form.controls.scheduleOff.value)).toBe('2035-01-10');
    });

    it('shows the pkid read-only and "編輯課程" as the title', () => {
      expect(el.querySelector('[data-testid=pkid]')?.textContent).toContain('100');
      expect(el.querySelector('h1')?.textContent).toContain('編輯課程');
    });

    it('updates with the route pkid and replaced n-n lists', () => {
      component.form.patchValue({ title: '新名稱', certificationPkids: [], jobCategoryPkids: [1] });

      component.save();

      const sent = service.update.calls.mostRecent().args[0];
      expect(sent.pkid).toBe(100);
      expect(sent.title).toBe('新名稱');
      expect(sent.scheduleOn).toBe('2025-01-10');
      expect(sent.certificationPkids).toEqual([]);
      expect(sent.jobCategoryPkids).toEqual([1]);
      expect(service.create).not.toHaveBeenCalled();
      expect(router.navigate).toHaveBeenCalledWith(['/courses', 100]);
    });

    it('returns to the list when the course cannot be loaded', () => {
      service.getById.and.returnValue(throwError(() => new Error('404')));
      (router.navigate as jasmine.Spy).calls.reset();

      create('99');

      expect(router.navigate).toHaveBeenCalledWith(['/courses']);
    });

    it('cancel() returns to the view page', () => {
      component.cancel();

      expect(router.navigate).toHaveBeenCalledWith(['/courses', 100]);
    });
  });

  describe('異動紀錄 badge', () => {
    it('is not shown in add mode', () => {
      create();

      expect(rowAuditBadgeInputs(fixture)).toBeNull();
    });

    it('shows the edited record in edit mode', () => {
      create('100');
      fixture.detectChanges();

      expect(rowAuditBadgeInputs(fixture)).toEqual({ tableName: 'Course', pkid: 100 });
    });
  });
});
