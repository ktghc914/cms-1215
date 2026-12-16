import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { of, throwError } from 'rxjs';

import { provideRowAuditStub, rowAuditBadgeInputs } from '../../../core/row-audit/testing';
import { PartnerService } from '../partner.service';
import { PARTNERS } from '../testing';
import { PartnerForm } from './partner-form';

describe('PartnerForm', () => {
  let fixture: ComponentFixture<PartnerForm>;
  let component: PartnerForm;
  let service: jasmine.SpyObj<PartnerService>;
  let router: Router;
  let messages: MessageService;

  function create(id?: string): void {
    fixture = TestBed.createComponent(PartnerForm);
    component = fixture.componentInstance;
    if (id) fixture.componentRef.setInput('id', id);
    fixture.detectChanges();
  }

  const valid = {
    name: ' 微軟課程 ',
    appKey: ' MS ',
    nameOnPartnerMenu: 'Microsoft',
    nameOnCourseDetailPage: 'Microsoft',
    displayOrder: 5,
    imageFilename: '  ',
  };

  beforeEach(async () => {
    service = jasmine.createSpyObj<PartnerService>('PartnerService', ['getById', 'create', 'update']);
    service.getById.and.callFake(() => of(structuredClone(PARTNERS[2])));
    service.create.and.returnValue(of({ ...structuredClone(PARTNERS[0]), pkid: 200 }));
    service.update.and.returnValue(of(undefined));

    await TestBed.configureTestingModule({
      imports: [PartnerForm],
      providers: [
        provideRowAuditStub(),
        provideRouter([]),
        provideNoopAnimations(),
        providePrimeNG(),
        MessageService,
        { provide: PartnerService, useValue: service },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    messages = TestBed.inject(MessageService);
    spyOn(router, 'navigate').and.resolveTo(true);
  });

  describe('add mode', () => {
    beforeEach(() => create());

    it('starts empty with display order 0 and no pkid field', () => {
      expect(component.isEdit()).toBeFalse();
      expect(component.form.getRawValue()).toEqual({
        name: '',
        appKey: '',
        nameOnPartnerMenu: '',
        nameOnCourseDetailPage: '',
        displayOrder: 0,
        imageFilename: '',
      });
      expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid=pkid]')).toBeNull();
      expect(service.getById).not.toHaveBeenCalled();
    });

    it('shows "新增合作廠商" as the title', () => {
      expect((fixture.nativeElement as HTMLElement).querySelector('h1')?.textContent).toContain(
        '新增合作廠商',
      );
    });

    it('requires the four name fields and does not submit an invalid form', () => {
      component.save();

      expect(service.create).not.toHaveBeenCalled();
      expect(component.showError('name')).toBeTrue();
      expect(component.showError('appKey')).toBeTrue();
      expect(component.showError('nameOnPartnerMenu')).toBeTrue();
      expect(component.showError('nameOnCourseDetailPage')).toBeTrue();
      expect(component.showError('imageFilename')).toBeFalse();
    });

    it('rejects whitespace-only names, over-length values, and a negative or empty display order', () => {
      component.form.patchValue({
        name: '   ',
        appKey: 'x'.repeat(11),
        nameOnPartnerMenu: 'x'.repeat(201),
        nameOnCourseDetailPage: 'x'.repeat(51),
        displayOrder: -1,
        imageFilename: 'x'.repeat(51),
      });
      const c = component.form.controls;
      expect(c.name.invalid).toBeTrue();
      expect(c.appKey.invalid).toBeTrue();
      expect(c.nameOnPartnerMenu.invalid).toBeTrue();
      expect(c.nameOnCourseDetailPage.invalid).toBeTrue();
      expect(c.displayOrder.invalid).toBeTrue();
      expect(c.imageFilename.invalid).toBeTrue();

      c.displayOrder.setValue(null);
      expect(c.displayOrder.invalid).toBeTrue();
    });

    it('creates with trimmed values and a null blank image, then opens the new record', () => {
      component.form.setValue(valid);

      component.save();

      expect(service.create).toHaveBeenCalledWith({
        pkid: 0,
        name: '微軟課程',
        appKey: 'MS',
        nameOnPartnerMenu: 'Microsoft',
        nameOnCourseDetailPage: 'Microsoft',
        displayOrder: 5,
        imageFilename: null,
      });
      expect(router.navigate).toHaveBeenCalledWith(['/partners', 200]);
    });

    it('shows the API error and stays on the page when create fails', () => {
      service.create.and.returnValue(
        throwError(() => new HttpErrorResponse({ status: 400, error: { title: '驗證失敗' } })),
      );
      spyOn(messages, 'add');
      component.form.setValue(valid);

      component.save();

      expect(messages.add).toHaveBeenCalledWith(
        jasmine.objectContaining({ severity: 'error', detail: '驗證失敗' }),
      );
      expect(router.navigate).not.toHaveBeenCalled();
      expect(component.saving()).toBeFalse();
    });

    it('cancel() returns to the list', () => {
      component.cancel();

      expect(router.navigate).toHaveBeenCalledWith(['/partners']);
    });
  });

  describe('edit mode', () => {
    beforeEach(() => create('131'));

    it('loads the partner by numeric id and patches the form (null image → empty)', () => {
      expect(service.getById).toHaveBeenCalledWith(131);
      expect(component.form.getRawValue()).toEqual({
        name: 'OffSec',
        appKey: 'OffSec',
        nameOnPartnerMenu: 'OffSec',
        nameOnCourseDetailPage: 'OffSec',
        displayOrder: 1,
        imageFilename: '',
      });
    });

    it('shows the pkid read-only and "編輯合作廠商" as the title', () => {
      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('[data-testid=pkid]')?.textContent).toContain('131');
      expect(el.querySelector('h1')?.textContent).toContain('編輯合作廠商');
    });

    it('updates with the route pkid', () => {
      component.form.patchValue({ name: 'OffSec 2', imageFilename: 'offsec.svg' });

      component.save();

      expect(service.update).toHaveBeenCalledWith(
        jasmine.objectContaining({ pkid: 131, name: 'OffSec 2', imageFilename: 'offsec.svg' }),
      );
      expect(service.create).not.toHaveBeenCalled();
      expect(router.navigate).toHaveBeenCalledWith(['/partners', 131]);
    });

    it('cancel() returns to the view page', () => {
      component.cancel();

      expect(router.navigate).toHaveBeenCalledWith(['/partners', 131]);
    });
  });

  describe('異動紀錄 badge', () => {
    it('is not shown in add mode', () => {
      create();

      expect(rowAuditBadgeInputs(fixture)).toBeNull();
    });

    it('shows the edited record in edit mode', () => {
      create('131');
      fixture.detectChanges();

      expect(rowAuditBadgeInputs(fixture)).toEqual({ tableName: 'Partner', pkid: 131 });
    });
  });
});
