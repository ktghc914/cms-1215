import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';
import { Confirmation, ConfirmationService, MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { of, throwError } from 'rxjs';

import { provideRowAuditStub, rowAuditBadgeInputs } from '../../../core/row-audit/testing';
import { signIn } from '../../../core/auth/testing';
import { LookupService } from '../../../core/lookup.service';
import { AppUserService } from '../app-user.service';
import { ROLES, USERS } from '../testing';
import { AppUserForm } from './app-user-form';

describe('AppUserForm', () => {
  let fixture: ComponentFixture<AppUserForm>;
  let component: AppUserForm;
  let service: jasmine.SpyObj<AppUserService>;
  let router: Router;
  let messages: MessageService;
  let confirmation: ConfirmationService;

  function create(id?: string): void {
    fixture = TestBed.createComponent(AppUserForm);
    component = fixture.componentInstance;
    if (id) fixture.componentRef.setInput('id', id);
    fixture.detectChanges();
  }

  function el(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(async () => {
    service = jasmine.createSpyObj<AppUserService>('AppUserService', ['getById', 'create', 'update', 'resetPassword']);
    service.getById.and.returnValue(of(USERS[0]));
    service.create.and.returnValue(of({ ...USERS[0], initialPassword: 'Init-One-Time#1' }));
    service.update.and.returnValue(of(undefined));
    service.resetPassword.and.returnValue(of({ initialPassword: 'Reset-One#2' }));

    await TestBed.configureTestingModule({
      imports: [AppUserForm],
      providers: [
        provideRowAuditStub(),
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoopAnimations(),
        providePrimeNG(),
        MessageService,
        ConfirmationService,
        { provide: AppUserService, useValue: service },
        { provide: LookupService, useValue: { appRoles: () => of(ROLES) } },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    messages = TestBed.inject(MessageService);
    confirmation = TestBed.inject(ConfirmationService);
    spyOn(router, 'navigate').and.resolveTo(true);
  });

  afterEach(() => sessionStorage.clear());

  it('has no password control or input', () => {
    create();

    expect(Object.keys(component.form.controls).some((k) => /password/i.test(k))).toBeFalse();
    expect(el().querySelector('input[type=password]')).toBeNull();
  });

  describe('add mode', () => {
    beforeEach(() => create());

    it('starts empty, active, with an editable UserId and the role options', () => {
      expect(component.isEdit()).toBeFalse();
      expect(component.form.controls.userId.enabled).toBeTrue();
      expect(component.form.controls.isActive.value).toBeTrue();
      expect(service.getById).not.toHaveBeenCalled();
      expect(component.roleOptions.length).toBe(2);
    });

    it('shows the title and the default-password hint', () => {
      expect(el().querySelector('h1')?.textContent).toContain('新增使用者');
      expect(el().querySelector('[data-testid=defaultPasswordHint]')).not.toBeNull();
    });

    it('does not submit an empty form', () => {
      component.save();

      expect(service.create).not.toHaveBeenCalled();
      expect(component.showError('userId')).toBeTrue();
      expect(component.showError('userName')).toBeTrue();
    });

    it('rejects an invalid e-mail and a blank name', () => {
      component.form.patchValue({ userId: 'not-an-email', userName: '   ' });

      component.save();

      expect(service.create).not.toHaveBeenCalled();
      expect(component.form.controls.userId.hasError('pattern')).toBeTrue();
      expect(component.form.controls.userName.hasError('required')).toBeTrue();
    });

    it('creates the user with trimmed values and roles, shows the one-time password once, then navigates to the view page', () => {
      component.form.setValue({
        userId: '  miles@example.com ',
        userName: ' Miles Sun ',
        isActive: false,
        roleIds: ['Admin', 'User'],
      });

      component.save();

      expect(service.create).toHaveBeenCalledWith({
        pkid: 0,
        userId: 'miles@example.com',
        userName: 'Miles Sun',
        isActive: false,
        roleIds: ['Admin', 'User'],
      });
      expect(component.initialPassword()).toBe('Init-One-Time#1');
      expect(router.navigate).not.toHaveBeenCalled();

      component.closePasswordDialog();

      expect(component.initialPassword()).toBeNull();
      expect(router.navigate).toHaveBeenCalledWith(['/app-users', 'miles@example.com']);
    });

    it('shows the API error and stays on the page when create fails', () => {
      service.create.and.returnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 409,
              error: { title: "UserId 'admin@example.com' already exists." },
            }),
        ),
      );
      spyOn(messages, 'add');
      component.form.patchValue({ userId: 'admin@example.com', userName: 'Dup' });

      component.save();

      expect(messages.add).toHaveBeenCalledWith(
        jasmine.objectContaining({
          severity: 'error',
          detail: "UserId 'admin@example.com' already exists.",
        }),
      );
      expect(router.navigate).not.toHaveBeenCalled();
      expect(component.saving()).toBeFalse();
    });

    it('cancel() returns to the list', () => {
      component.cancel();

      expect(router.navigate).toHaveBeenCalledWith(['/app-users']);
    });
  });

  describe('edit mode', () => {
    beforeEach(() => create('helen@example.com'));

    it('loads the user and lookups in parallel and patches the form', () => {
      expect(service.getById).toHaveBeenCalledWith('helen@example.com');
      expect(component.form.getRawValue()).toEqual({
        userId: 'helen@example.com',
        userName: 'Helen',
        isActive: true,
        roleIds: ['Admin', 'User'],
      });
    });

    it('locks the UserId (primary key) and hides the default-password hint', () => {
      expect(component.form.controls.userId.disabled).toBeTrue();
      expect(el().querySelector('h1')?.textContent).toContain('編輯使用者');
      expect(el().querySelector('[data-testid=defaultPasswordHint]')).toBeNull();
    });

    it('updates with the pkid and the locked UserId, without any password field', () => {
      component.form.patchValue({ userName: 'Helen Wu', isActive: false, roleIds: [] });

      component.save();

      const request = service.update.calls.mostRecent().args[0];
      expect(request).toEqual({
        pkid: 2,
        userId: 'helen@example.com',
        userName: 'Helen Wu',
        isActive: false,
        roleIds: [],
      });
      expect(service.create).not.toHaveBeenCalled();
      expect(router.navigate).toHaveBeenCalledWith(['/app-users', 'helen@example.com']);
    });

    it('cancel() returns to the view page', () => {
      component.cancel();

      expect(router.navigate).toHaveBeenCalledWith(['/app-users', 'helen@example.com']);
    });
  });

  describe('reset password', () => {
    // signIn() must run before create(), which instantiates AuthService.
    function resetButton(): HTMLButtonElement | null {
      return el().querySelector('[data-testid=resetPasswordButton] button');
    }

    function acceptConfirm(): { message: string } {
      const captured = { message: '' };
      spyOn(confirmation, 'confirm').and.callFake((c: Confirmation) => {
        captured.message = c.message ?? '';
        c.accept?.();
        return confirmation;
      });
      return captured;
    }

    it('shows the button to an Admin in edit mode', () => {
      signIn({ role: ['Admin', 'User'] });
      create('helen@example.com');

      expect(resetButton()).not.toBeNull();
      expect(resetButton()?.textContent).toContain('Reset Password');
      expect(resetButton()?.type).toBe('button'); // never submits the form
    });

    it('hides the button from a non-Admin', () => {
      signIn({ role: 'User' });
      create('helen@example.com');

      expect(component.isAdmin()).toBeFalse();
      expect(resetButton()).toBeNull();
    });

    it('hides the button from a user with no roles', () => {
      signIn();
      create('helen@example.com');

      expect(resetButton()).toBeNull();
    });

    it('hides the button in add mode, even for an Admin', () => {
      signIn({ role: 'Admin' });
      create();

      expect(resetButton()).toBeNull();
    });

    it('confirms naming the user, then sends only the UserId and shows success', () => {
      signIn({ role: 'Admin' });
      create('helen@example.com');
      const confirm = acceptConfirm();
      const add = spyOn(messages, 'add');

      resetButton()!.click();

      expect(confirm.message).toContain('Helen（helen@example.com）');
      expect(service.resetPassword).toHaveBeenCalledOnceWith('helen@example.com');
      expect(component.initialPassword()).toBe('Reset-One#2');
      expect(add).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'success' }));
      expect(service.update).not.toHaveBeenCalled();
      expect(router.navigate).not.toHaveBeenCalled();
    });

    it('copies the one-time password to the clipboard and forgets it when the dialog is closed', async () => {
      signIn({ role: 'Admin' });
      create('helen@example.com');
      acceptConfirm();
      const write = spyOn(navigator.clipboard, 'writeText').and.resolveTo();
      component.confirmResetPassword();

      component.copyInitialPassword();
      await fixture.whenStable();

      expect(write).toHaveBeenCalledOnceWith('Reset-One#2');

      component.closePasswordDialog();

      expect(component.initialPassword()).toBeNull();
      expect(router.navigate).not.toHaveBeenCalled();
    });

    it('does nothing when the confirmation is rejected', () => {
      signIn({ role: 'Admin' });
      create('helen@example.com');
      spyOn(confirmation, 'confirm').and.callFake((c: Confirmation) => {
        c.reject?.();
        return confirmation;
      });

      component.confirmResetPassword();

      expect(service.resetPassword).not.toHaveBeenCalled();
    });

    it('shows the API error (e.g. 403) when the reset fails', () => {
      signIn({ role: 'Admin' });
      create('helen@example.com');
      acceptConfirm();
      service.resetPassword.and.returnValue(
        throwError(() => new HttpErrorResponse({ status: 403, statusText: 'Forbidden' })),
      );
      const add = spyOn(messages, 'add');

      component.confirmResetPassword();

      expect(add).toHaveBeenCalledWith(
        jasmine.objectContaining({ severity: 'error', summary: '重設密碼失敗', detail: '403 Forbidden' }),
      );
      expect(component.resetting()).toBeFalse();
    });

    it('does not open the confirmation for a non-Admin even if called directly', () => {
      signIn({ role: 'User' });
      create('helen@example.com');
      const confirm = spyOn(confirmation, 'confirm');

      component.confirmResetPassword();

      expect(confirm).not.toHaveBeenCalled();
      expect(service.resetPassword).not.toHaveBeenCalled();
    });
  });

  describe('異動紀錄 badge', () => {
    it('is not shown in add mode', () => {
      create();

      expect(rowAuditBadgeInputs(fixture)).toBeNull();
    });

    it('shows the edited record in edit mode', () => {
      create('helen@example.com');
      fixture.detectChanges();

      expect(rowAuditBadgeInputs(fixture)).toEqual({ tableName: 'AppUser', pkid: USERS[0].pkid });
    });
  });
});
