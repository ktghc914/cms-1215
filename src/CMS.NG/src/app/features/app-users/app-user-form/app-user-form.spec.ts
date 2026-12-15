import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { of, throwError } from 'rxjs';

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
    service = jasmine.createSpyObj<AppUserService>('AppUserService', ['getById', 'create', 'update']);
    service.getById.and.returnValue(of(USERS[0]));
    service.create.and.returnValue(of(USERS[0]));
    service.update.and.returnValue(of(undefined));

    await TestBed.configureTestingModule({
      imports: [AppUserForm],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        providePrimeNG(),
        MessageService,
        { provide: AppUserService, useValue: service },
        { provide: LookupService, useValue: { appRoles: () => of(ROLES) } },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    messages = TestBed.inject(MessageService);
    spyOn(router, 'navigate').and.resolveTo(true);
  });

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

    it('creates the user with trimmed values and roles, then navigates to the view page', () => {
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
});
