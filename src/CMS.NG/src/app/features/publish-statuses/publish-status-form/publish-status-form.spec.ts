import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { of, throwError } from 'rxjs';

import { provideRowAuditStub, rowAuditBadgeInputs } from '../../../core/row-audit/testing';
import { PublishStatusService } from '../publish-status.service';
import { STATUSES } from '../testing';
import { PublishStatusForm } from './publish-status-form';

describe('PublishStatusForm', () => {
  let fixture: ComponentFixture<PublishStatusForm>;
  let component: PublishStatusForm;
  let service: jasmine.SpyObj<PublishStatusService>;
  let router: Router;
  let messages: MessageService;

  function create(id?: string): void {
    fixture = TestBed.createComponent(PublishStatusForm);
    component = fixture.componentInstance;
    if (id) fixture.componentRef.setInput('id', id);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    service = jasmine.createSpyObj<PublishStatusService>('PublishStatusService', [
      'getById',
      'create',
      'update',
    ]);
    service.getById.and.callFake(() => of(structuredClone(STATUSES[1])));
    service.create.and.returnValue(of(structuredClone(STATUSES[0])));
    service.update.and.returnValue(of(undefined));

    await TestBed.configureTestingModule({
      imports: [PublishStatusForm],
      providers: [
        provideRowAuditStub(),
        provideRouter([]),
        provideNoopAnimations(),
        providePrimeNG(),
        MessageService,
        { provide: PublishStatusService, useValue: service },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    messages = TestBed.inject(MessageService);
    spyOn(router, 'navigate').and.resolveTo(true);
  });

  describe('add mode', () => {
    beforeEach(() => create());

    it('starts empty with an editable pkid and unchecked flags', () => {
      expect(component.isEdit()).toBeFalse();
      expect(component.form.controls.pkid.enabled).toBeTrue();
      expect(component.form.getRawValue()).toEqual({
        pkid: null,
        description: '',
        isDraft: false,
        isPublished: false,
        isDiscontinued: false,
      });
      expect(service.getById).not.toHaveBeenCalled();
    });

    it('shows "新增發布狀態" as the title', () => {
      expect((fixture.nativeElement as HTMLElement).querySelector('h1')?.textContent).toContain(
        '新增發布狀態',
      );
    });

    it('requires pkid and description and does not submit an invalid form', () => {
      component.save();

      expect(service.create).not.toHaveBeenCalled();
      expect(component.showError('pkid')).toBeTrue();
      expect(component.showError('description')).toBeTrue();
    });

    it('rejects pkid outside 1–255 and descriptions over 50 chars', () => {
      component.form.patchValue({ pkid: 0, description: 'x'.repeat(51) });
      expect(component.form.controls.pkid.invalid).toBeTrue();
      expect(component.form.controls.description.invalid).toBeTrue();

      component.form.patchValue({ pkid: 256 });
      expect(component.form.controls.pkid.invalid).toBeTrue();
    });

    it('creates with a trimmed description and navigates to the view page', () => {
      component.form.setValue({
        pkid: 9,
        description: ' 審核中 ',
        isDraft: true,
        isPublished: false,
        isDiscontinued: false,
      });

      component.save();

      expect(service.create).toHaveBeenCalledWith({
        pkid: 9,
        description: '審核中',
        isDraft: true,
        isPublished: false,
        isDiscontinued: false,
      });
      expect(router.navigate).toHaveBeenCalledWith(['/publish-statuses', 9]);
    });

    it('shows the API error and stays on the page when create fails', () => {
      service.create.and.returnValue(
        throwError(() => new HttpErrorResponse({ status: 409, error: { title: '主代碼 1 已存在。' } })),
      );
      spyOn(messages, 'add');
      component.form.patchValue({ pkid: 1, description: 'Dup' });

      component.save();

      expect(messages.add).toHaveBeenCalledWith(
        jasmine.objectContaining({ severity: 'error', detail: '主代碼 1 已存在。' }),
      );
      expect(router.navigate).not.toHaveBeenCalled();
      expect(component.saving()).toBeFalse();
    });

    it('cancel() returns to the list', () => {
      component.cancel();

      expect(router.navigate).toHaveBeenCalledWith(['/publish-statuses']);
    });
  });

  describe('edit mode', () => {
    beforeEach(() => create('2'));

    it('loads the status by numeric id and patches the form', () => {
      expect(service.getById).toHaveBeenCalledWith(2);
      expect(component.form.getRawValue()).toEqual({
        pkid: 2,
        description: '上架中',
        isDraft: false,
        isPublished: true,
        isDiscontinued: false,
      });
    });

    it('locks the pkid (primary key)', () => {
      expect(component.form.controls.pkid.disabled).toBeTrue();
    });

    it('shows "編輯發布狀態" as the title', () => {
      expect((fixture.nativeElement as HTMLElement).querySelector('h1')?.textContent).toContain(
        '編輯發布狀態',
      );
    });

    it('updates with the locked pkid', () => {
      component.form.patchValue({ description: '上架', isDraft: true });

      component.save();

      expect(service.update).toHaveBeenCalledWith(
        jasmine.objectContaining({ pkid: 2, description: '上架', isDraft: true }),
      );
      expect(service.create).not.toHaveBeenCalled();
      expect(router.navigate).toHaveBeenCalledWith(['/publish-statuses', 2]);
    });

    it('cancel() returns to the view page', () => {
      component.cancel();

      expect(router.navigate).toHaveBeenCalledWith(['/publish-statuses', 2]);
    });
  });

  describe('異動紀錄 badge', () => {
    it('is not shown in add mode', () => {
      create();

      expect(rowAuditBadgeInputs(fixture)).toBeNull();
    });

    it('shows the edited record in edit mode', () => {
      create('2');
      fixture.detectChanges();

      expect(rowAuditBadgeInputs(fixture)).toEqual({ tableName: 'PublishStatus', pkid: 2 });
    });
  });
});
