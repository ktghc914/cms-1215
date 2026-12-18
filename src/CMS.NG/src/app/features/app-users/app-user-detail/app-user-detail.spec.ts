import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { By } from '@angular/platform-browser';
import { Router, RouterLink, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { NEVER, of, throwError } from 'rxjs';

import { provideRowAuditStub, rowAuditBadgeInputs } from '../../../core/row-audit/testing';
import { AppUserService } from '../app-user.service';
import { USERS } from '../testing';
import { AppUserDetail } from './app-user-detail';

describe('AppUserDetail', () => {
  let fixture: ComponentFixture<AppUserDetail>;
  let service: jasmine.SpyObj<AppUserService>;

  function create(id: string): HTMLElement {
    fixture = TestBed.createComponent(AppUserDetail);
    fixture.componentRef.setInput('id', id);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(async () => {
    service = jasmine.createSpyObj<AppUserService>('AppUserService', ['getById']);

    await TestBed.configureTestingModule({
      imports: [AppUserDetail],
      providers: [
        provideRowAuditStub(),
        provideRouter([]),
        provideNoopAnimations(),
        providePrimeNG(),
        MessageService,
        { provide: AppUserService, useValue: service },
      ],
    }).compileComponents();
  });

  it('loads the user by route id and renders its fields and role chips', () => {
    service.getById.and.returnValue(of(USERS[0]));

    const el = create('helen@example.com');

    expect(service.getById).toHaveBeenCalledWith('helen@example.com');
    expect(el.querySelector('[data-testid=userId]')?.textContent).toContain('helen@example.com');
    expect(el.querySelector('[data-testid=userName]')?.textContent).toContain('Helen');
    expect(el.querySelector('[data-testid=isActive]')?.textContent).toContain('啟用');
    expect(el.querySelector('[data-testid=passwordUpdatedTime]')?.textContent).toContain('2026-03-10 07:30');   // stored local time shown as is, not shifted by a UTC assumption
    expect(el.textContent).toContain('角色（2）');
    expect(el.textContent).toContain('Administrator (Admin)');
    expect(el.textContent).toContain('User (User)');
  });

  it('links each role chip to the AppRole detail page', () => {
    service.getById.and.returnValue(of(USERS[0]));

    create('helen@example.com');

    const chip = fixture.debugElement.query(By.css('[data-testid="role-Admin"]'));
    expect(chip.injector.get(RouterLink).urlTree?.toString()).toBe('/app-roles/Admin');
  });

  it('shows placeholders for an inactive user without roles or password change', () => {
    service.getById.and.returnValue(of(USERS[1]));

    const el = create('admin@example.com');

    expect(el.querySelector('[data-testid=isActive]')?.textContent).toContain('停用');
    expect(el.querySelector('[data-testid=passwordUpdatedTime]')?.textContent?.trim()).toBe('—');
    expect(el.textContent).toContain('尚未指派角色');
  });

  it('links the edit button to the edit route', () => {
    service.getById.and.returnValue(of(USERS[0]));

    create('helen@example.com');

    const edit = fixture.debugElement
      .queryAll(By.directive(RouterLink))
      .find((de) => (de.nativeElement as HTMLElement).textContent?.includes('編輯'));
    expect(edit?.injector.get(RouterLink).urlTree?.toString()).toBe(
      '/app-users/helen@example.com/edit',
    );
  });

  it('navigates back to the list when the user is not found', () => {
    service.getById.and.returnValue(throwError(() => new Error('404')));
    const router = TestBed.inject(Router);
    spyOn(router, 'navigate');

    create('nobody@example.com');

    expect(router.navigate).toHaveBeenCalledWith(['/app-users']);
  });

  it('shows the 異動紀錄 badge for this record in the header', () => {
    service.getById.and.returnValue(of(structuredClone(USERS[0])));

    create(USERS[0].userId);

    expect(rowAuditBadgeInputs(fixture)).toEqual({ tableName: 'AppUser', pkid: USERS[0].pkid });
  });

  it('shows no 異動紀錄 badge while the record is loading', () => {
    service.getById.and.returnValue(NEVER);

    create(USERS[0].userId);

    expect(rowAuditBadgeInputs(fixture)).toBeNull();
  });
});
