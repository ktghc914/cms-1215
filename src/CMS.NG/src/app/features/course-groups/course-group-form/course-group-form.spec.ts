import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { of, throwError } from 'rxjs';

import { provideRowAuditStub, rowAuditBadgeInputs } from '../../../core/row-audit/testing';
import { CourseGroupService } from '../course-group.service';
import { COURSE_GROUPS } from '../testing';
import { CourseGroupForm } from './course-group-form';

describe('CourseGroupForm', () => {
  let fixture: ComponentFixture<CourseGroupForm>;
  let component: CourseGroupForm;
  let service: jasmine.SpyObj<CourseGroupService>;
  let router: Router;
  let messages: MessageService;

  function create(id?: string): void {
    fixture = TestBed.createComponent(CourseGroupForm);
    component = fixture.componentInstance;
    if (id) fixture.componentRef.setInput('id', id);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    service = jasmine.createSpyObj<CourseGroupService>('CourseGroupService', [
      'getById',
      'create',
      'update',
    ]);
    service.getById.and.callFake(() => of(structuredClone(COURSE_GROUPS[1])));
    service.create.and.returnValue(of({ ...structuredClone(COURSE_GROUPS[1]), pkid: 300 }));
    service.update.and.returnValue(of(undefined));

    await TestBed.configureTestingModule({
      imports: [CourseGroupForm],
      providers: [
        provideRowAuditStub(),
        provideRouter([]),
        provideNoopAnimations(),
        providePrimeNG(),
        MessageService,
        { provide: CourseGroupService, useValue: service },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    messages = TestBed.inject(MessageService);
    spyOn(router, 'navigate').and.resolveTo(true);
  });

  describe('add mode', () => {
    beforeEach(() => create());

    it('starts empty with no pkid field and no Partner picker', () => {
      const el = fixture.nativeElement as HTMLElement;
      expect(component.isEdit()).toBeFalse();
      expect(component.form.getRawValue()).toEqual({ description: '' });
      expect(el.querySelector('[data-testid=pkid]')).toBeNull();
      expect(el.querySelector('p-multiselect')).toBeNull();
      expect(service.getById).not.toHaveBeenCalled();
    });

    it('shows "新增課程群組" as the title', () => {
      expect((fixture.nativeElement as HTMLElement).querySelector('h1')?.textContent).toContain(
        '新增課程群組',
      );
    });

    it('requires a description and does not submit an invalid form', () => {
      component.save();

      expect(service.create).not.toHaveBeenCalled();
      expect(component.showError('description')).toBeTrue();
    });

    it('rejects a whitespace-only or over-length description', () => {
      const c = component.form.controls.description;
      c.setValue('   ');
      expect(c.invalid).toBeTrue();
      c.setValue('x'.repeat(101));
      expect(c.invalid).toBeTrue();
      c.setValue('x'.repeat(100));
      expect(c.valid).toBeTrue();
    });

    it('creates with a trimmed description, then opens the new record', () => {
      component.form.setValue({ description: '  Kubernetes系列 ' });

      component.save();

      expect(service.create).toHaveBeenCalledWith({ pkid: 0, description: 'Kubernetes系列' });
      expect(router.navigate).toHaveBeenCalledWith(['/course-groups', 300]);
    });

    it('shows the API error and stays on the page when create fails', () => {
      service.create.and.returnValue(
        throwError(() => new HttpErrorResponse({ status: 400, error: { title: '驗證失敗' } })),
      );
      spyOn(messages, 'add');
      component.form.setValue({ description: 'x' });

      component.save();

      expect(messages.add).toHaveBeenCalledWith(
        jasmine.objectContaining({ severity: 'error', detail: '驗證失敗' }),
      );
      expect(router.navigate).not.toHaveBeenCalled();
      expect(component.saving()).toBeFalse();
    });

    it('cancel() returns to the list', () => {
      component.cancel();

      expect(router.navigate).toHaveBeenCalledWith(['/course-groups']);
    });
  });

  describe('edit mode', () => {
    beforeEach(() => create('38'));

    it('loads the group by numeric id and patches the form', () => {
      expect(service.getById).toHaveBeenCalledWith(38);
      expect(component.form.getRawValue()).toEqual({ description: '網頁進階設計系列' });
    });

    it('shows the pkid read-only and "編輯課程群組" as the title', () => {
      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('[data-testid=pkid]')?.textContent).toContain('38');
      expect(el.querySelector('h1')?.textContent).toContain('編輯課程群組');
    });

    it('updates with the route pkid', () => {
      component.form.patchValue({ description: '網頁設計系列' });

      component.save();

      expect(service.update).toHaveBeenCalledWith({ pkid: 38, description: '網頁設計系列' });
      expect(service.create).not.toHaveBeenCalled();
      expect(router.navigate).toHaveBeenCalledWith(['/course-groups', 38]);
    });

    it('returns to the list when the group cannot be loaded', () => {
      service.getById.and.returnValue(throwError(() => new Error('404')));
      (router.navigate as jasmine.Spy).calls.reset();

      create('99');

      expect(router.navigate).toHaveBeenCalledWith(['/course-groups']);
    });

    it('cancel() returns to the view page', () => {
      component.cancel();

      expect(router.navigate).toHaveBeenCalledWith(['/course-groups', 38]);
    });
  });

  describe('異動紀錄 badge', () => {
    it('is not shown in add mode', () => {
      create();

      expect(rowAuditBadgeInputs(fixture)).toBeNull();
    });

    it('shows the edited record in edit mode', () => {
      create('38');
      fixture.detectChanges();

      expect(rowAuditBadgeInputs(fixture)).toEqual({ tableName: 'CourseGroup', pkid: 38 });
    });
  });
});
