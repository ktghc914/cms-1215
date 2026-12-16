import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { Select } from 'primeng/select';
import { of, throwError } from 'rxjs';

import { LookupService } from '../../../core/lookup.service';
import { MenuService } from '../../../core/menu/menu.service';
import { MenuServiceStub, provideMenuStub } from '../../../core/menu/testing';
import { MenuAuthorizationService } from '../menu-authorization.service';
import { ROLE_LOOKUPS, USER_AUTHORIZATION } from '../testing';
import { MenuAuthorizationPage } from './menu-authorization-page';

describe('MenuAuthorizationPage', () => {
  let fixture: ComponentFixture<MenuAuthorizationPage>;
  let el: HTMLElement;
  let service: jasmine.SpyObj<MenuAuthorizationService>;
  let lookups: jasmine.SpyObj<LookupService>;

  beforeEach(async () => {
    service = jasmine.createSpyObj<MenuAuthorizationService>('MenuAuthorizationService', ['get', 'save']);
    service.get.and.returnValue(of(structuredClone(USER_AUTHORIZATION)));
    service.save.and.returnValue(of(undefined));
    lookups = jasmine.createSpyObj<LookupService>('LookupService', ['appRoles']);
    lookups.appRoles.and.returnValue(of(structuredClone(ROLE_LOOKUPS)));

    await TestBed.configureTestingModule({
      imports: [MenuAuthorizationPage],
      providers: [
        provideMenuStub(),
        provideRouter([]),
        provideNoopAnimations(),
        providePrimeNG(),
        MessageService,
        { provide: MenuAuthorizationService, useValue: service },
        { provide: LookupService, useValue: lookups },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(MenuAuthorizationPage);
    fixture.detectChanges();
    el = fixture.nativeElement as HTMLElement;
  });

  /** ngModel writes checkbox values asynchronously, so let it settle. */
  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function pickRole(roleId: string): Promise<void> {
    fixture.componentInstance.selectRole(roleId);
    await settle();
  }

  function checkbox(testId: string): HTMLInputElement {
    return el.querySelector(`[data-testid="${testId}"] input`) as HTMLInputElement;
  }

  async function click(testId: string): Promise<void> {
    checkbox(testId).click();
    await settle();
  }

  async function createWithRoleParam(roleId: string): Promise<void> {
    fixture.destroy();
    service.get.calls.reset();
    fixture = TestBed.createComponent(MenuAuthorizationPage);
    fixture.componentRef.setInput('roleId', roleId);
    el = fixture.nativeElement as HTMLElement;
    await settle();
  }

  it('preselects the role from the roleId query param and loads its grants', async () => {
    await createWithRoleParam('User');

    expect(service.get).toHaveBeenCalledOnceWith('User');
    const select = fixture.debugElement.query(By.directive(Select)).componentInstance as Select;
    expect(select.modelValue()).toBe('User');
    expect(fixture.componentInstance.authorization()).toEqual(USER_AUTHORIZATION);
  });

  it('ignores an Admin roleId query param', async () => {
    await createWithRoleParam('admin');

    expect(service.get).not.toHaveBeenCalled();
    expect(fixture.componentInstance.authorization()).toBeNull();
  });

  it('offers every role except Admin in the dropdown', async () => {
    const select = fixture.debugElement.query(By.directive(Select)).componentInstance as Select;

    expect((select.options as { roleId: string }[]).map((o) => o.roleId)).toEqual(['Editor', 'User']);
  });

  it('shows no tree and disables save until a role is picked', async () => {
    expect(el.querySelector('[data-testid="group-Home"]')).toBeNull();
    expect((el.querySelector('[data-testid="save"] button') as HTMLButtonElement).disabled).toBeTrue();
  });

  it('loads the picked role and ticks its granted items', async () => {
    await pickRole('User');

    expect(service.get).toHaveBeenCalledWith('User');
    expect(checkbox('item-Course').checked).toBeTrue();
    expect(checkbox('item-FeaturedPromoItem').checked).toBeTrue();
    expect(checkbox('item-AppUser').checked).toBeFalse();
    expect(checkbox('item-Partner').checked).toBeFalse();
  });

  it('a group checkbox selects all its items, and clears them when all are selected', async () => {
    await pickRole('User');

    await click('group-Admin');
    expect(checkbox('item-AppUser').checked).toBeTrue();
    expect(checkbox('item-AppRole').checked).toBeTrue();
    expect(checkbox('group-Admin').checked).toBeTrue();

    await click('group-Admin');
    expect(checkbox('item-AppUser').checked).toBeFalse();
    expect(checkbox('item-AppRole').checked).toBeFalse();
  });

  it('a partly granted group selects all on click', async () => {
    await pickRole('User');

    await click('group-Course'); // Course granted, Partner not
    expect(checkbox('item-Partner').checked).toBeTrue();
    expect(checkbox('item-Course').checked).toBeTrue();
  });

  it('tags inactive groups and items 停用 and keeps them grantable', async () => {
    await pickRole('User');

    expect(el.querySelector('[data-testid="group-Admin-inactive"]')?.textContent).toContain('停用');
    expect(el.querySelector('[data-testid="item-Partner-inactive"]')?.textContent).toContain('停用');
    expect(el.querySelector('[data-testid="group-Home-inactive"]')).toBeNull();
    expect(el.querySelector('[data-testid="item-Course-inactive"]')).toBeNull();

    await click('item-Partner');
    expect(checkbox('item-Partner').checked).toBeTrue();
  });

  it('saves the full set of ticked item ids, then reloads the sidebar', async () => {
    const menu = TestBed.inject(MenuService) as unknown as MenuServiceStub;
    await pickRole('User');
    await click('item-AppUser');
    await click('item-FeaturedPromoItem');

    (el.querySelector('[data-testid="save"] button') as HTMLButtonElement).click();

    expect(service.save).toHaveBeenCalledOnceWith('User', ['AppUser', 'Course']);
    expect(menu.reloadCalls).toBe(1);
  });

  it('does not reload the sidebar when saving fails', async () => {
    const menu = TestBed.inject(MenuService) as unknown as MenuServiceStub;
    const messages = TestBed.inject(MessageService);
    spyOn(messages, 'add');
    service.save.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 400, error: { title: 'Unknown menu item(s)' } })),
    );
    await pickRole('User');

    (el.querySelector('[data-testid="save"] button') as HTMLButtonElement).click();

    expect(menu.reloadCalls).toBe(0);
    expect(messages.add).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'error', summary: '儲存失敗' }));
  });
});
