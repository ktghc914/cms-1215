import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { By } from '@angular/platform-browser';
import { Router, RouterLink, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { of, throwError } from 'rxjs';

import { AppRoleService } from '../app-role.service';
import { ROLES } from '../testing';
import { AppRoleDetail } from './app-role-detail';

describe('AppRoleDetail', () => {
  let fixture: ComponentFixture<AppRoleDetail>;
  let service: jasmine.SpyObj<AppRoleService>;

  function create(id: string): HTMLElement {
    fixture = TestBed.createComponent(AppRoleDetail);
    fixture.componentRef.setInput('id', id);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(async () => {
    service = jasmine.createSpyObj<AppRoleService>('AppRoleService', ['getById']);

    await TestBed.configureTestingModule({
      imports: [AppRoleDetail],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        providePrimeNG(),
        MessageService,
        { provide: AppRoleService, useValue: service },
      ],
    }).compileComponents();
  });

  it('loads the role by route id and renders its fields and users', () => {
    service.getById.and.returnValue(of(ROLES[0]));

    const el = create('Admin');

    expect(service.getById).toHaveBeenCalledWith('Admin');
    expect(el.querySelector('[data-testid=roleId]')?.textContent).toContain('Admin');
    expect(el.querySelector('[data-testid=roleName]')?.textContent).toContain('Administrator');
    expect(el.textContent).toContain('helen (helen)');
  });

  it('shows an empty-state message when no users are assigned', () => {
    service.getById.and.returnValue(of(ROLES[1]));

    const el = create('User');

    expect(el.textContent).toContain('尚未指派使用者');
  });

  it('links the edit button to the edit route', () => {
    service.getById.and.returnValue(of(ROLES[0]));

    create('Admin');

    const edit = fixture.debugElement
      .queryAll(By.directive(RouterLink))
      .find((de) => (de.nativeElement as HTMLElement).textContent?.includes('編輯'));
    expect(edit?.injector.get(RouterLink).urlTree?.toString()).toBe('/app-roles/Admin/edit');
  });

  it('links each user chip to the AppUser detail page', () => {
    service.getById.and.returnValue(of(ROLES[0]));

    create('Admin');

    const chip = fixture.debugElement.query(By.css('[data-testid="user-helen"]'));
    expect(chip.injector.get(RouterLink).urlTree?.toString()).toBe('/app-users/helen');
  });

  it('navigates back to the list when the role is not found', () => {
    service.getById.and.returnValue(throwError(() => new Error('404')));
    const router = TestBed.inject(Router);
    spyOn(router, 'navigate');

    create('Nope');

    expect(router.navigate).toHaveBeenCalledWith(['/app-roles']);
  });
});
