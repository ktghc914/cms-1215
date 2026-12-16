import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { of, throwError } from 'rxjs';

import { provideRowAuditStub, rowAuditBadgeInputs } from '../../../core/row-audit/testing';
import { LookupService } from '../../../core/lookup.service';
import { AppRoleService } from '../app-role.service';
import { ROLES, USERS } from '../testing';
import { AppRoleForm } from './app-role-form';

describe('AppRoleForm', () => {
  let fixture: ComponentFixture<AppRoleForm>;
  let component: AppRoleForm;
  let service: jasmine.SpyObj<AppRoleService>;
  let router: Router;
  let messages: MessageService;

  function create(id?: string): void {
    fixture = TestBed.createComponent(AppRoleForm);
    component = fixture.componentInstance;
    if (id) fixture.componentRef.setInput('id', id);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    service = jasmine.createSpyObj<AppRoleService>('AppRoleService', ['getById', 'create', 'update']);
    service.getById.and.returnValue(of(ROLES[0]));
    service.create.and.returnValue(of(ROLES[0]));
    service.update.and.returnValue(of(undefined));

    await TestBed.configureTestingModule({
      imports: [AppRoleForm],
      providers: [
        provideRowAuditStub(),
        provideRouter([]),
        provideNoopAnimations(),
        providePrimeNG(),
        MessageService,
        { provide: AppRoleService, useValue: service },
        { provide: LookupService, useValue: { appUsers: () => of(USERS) } },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    messages = TestBed.inject(MessageService);
    spyOn(router, 'navigate').and.resolveTo(true);
  });

  describe('add mode', () => {
    beforeEach(() => create());

    it('starts empty with the default permission level and an editable RoleId', () => {
      expect(component.isEdit()).toBeFalse();
      expect(component.form.controls.roleId.enabled).toBeTrue();
      expect(component.form.controls.permissionLevel.value).toBe(100);
      expect(service.getById).not.toHaveBeenCalled();
      expect(component.userOptions.length).toBe(2);
    });

    it('shows "新增角色" as the title', () => {
      expect((fixture.nativeElement as HTMLElement).querySelector('h1')?.textContent).toContain(
        '新增角色',
      );
    });

    it('does not submit an invalid form', () => {
      component.save();

      expect(service.create).not.toHaveBeenCalled();
      expect(component.form.controls.roleId.touched).toBeTrue();
      expect(component.showError('roleId')).toBeTrue();
    });

    it('creates the role with trimmed values and navigates to the view page', () => {
      component.form.setValue({
        roleId: ' Editor ',
        roleName: ' Content Editor ',
        permissionLevel: 10,
        description: '  ',
        userIds: ['helen', 'jenny'],
      });

      component.save();

      expect(service.create).toHaveBeenCalledWith({
        pkid: 0,
        roleId: 'Editor',
        roleName: 'Content Editor',
        permissionLevel: 10,
        description: null,
        userIds: ['helen', 'jenny'],
      });
      expect(router.navigate).toHaveBeenCalledWith(['/app-roles', 'Editor']);
    });

    it('shows the API error and stays on the page when create fails', () => {
      service.create.and.returnValue(
        throwError(
          () => new HttpErrorResponse({ status: 409, error: { title: "RoleId 'Admin' already exists." } }),
        ),
      );
      spyOn(messages, 'add');
      component.form.patchValue({ roleId: 'Admin', roleName: 'Dup' });

      component.save();

      expect(messages.add).toHaveBeenCalledWith(
        jasmine.objectContaining({ severity: 'error', detail: "RoleId 'Admin' already exists." }),
      );
      expect(router.navigate).not.toHaveBeenCalled();
      expect(component.saving()).toBeFalse();
    });

    it('cancel() returns to the list', () => {
      component.cancel();

      expect(router.navigate).toHaveBeenCalledWith(['/app-roles']);
    });
  });

  describe('edit mode', () => {
    beforeEach(() => create('Admin'));

    it('loads the role and lookups in parallel and patches the form', () => {
      expect(service.getById).toHaveBeenCalledWith('Admin');
      expect(component.form.getRawValue()).toEqual({
        roleId: 'Admin',
        roleName: 'Administrator',
        permissionLevel: 1,
        description: '系統管理員',
        userIds: ['helen'],
      });
    });

    it('locks the RoleId (primary key)', () => {
      expect(component.form.controls.roleId.disabled).toBeTrue();
    });

    it('shows "編輯角色" as the title', () => {
      expect((fixture.nativeElement as HTMLElement).querySelector('h1')?.textContent).toContain(
        '編輯角色',
      );
    });

    it('updates with the pkid and the locked RoleId', () => {
      component.form.patchValue({ roleName: 'Admins', userIds: [] });

      component.save();

      expect(service.update).toHaveBeenCalledWith(
        jasmine.objectContaining({ pkid: 1, roleId: 'Admin', roleName: 'Admins', userIds: [] }),
      );
      expect(service.create).not.toHaveBeenCalled();
      expect(router.navigate).toHaveBeenCalledWith(['/app-roles', 'Admin']);
    });

    it('cancel() returns to the view page', () => {
      component.cancel();

      expect(router.navigate).toHaveBeenCalledWith(['/app-roles', 'Admin']);
    });
  });

  describe('異動紀錄 badge', () => {
    it('is not shown in add mode', () => {
      create();

      expect(rowAuditBadgeInputs(fixture)).toBeNull();
    });

    it('shows the edited record in edit mode', () => {
      create('Admin');
      fixture.detectChanges();

      expect(rowAuditBadgeInputs(fixture)).toEqual({ tableName: 'AppRole', pkid: ROLES[0].pkid });
    });
  });
});
